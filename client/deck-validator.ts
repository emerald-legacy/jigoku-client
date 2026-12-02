/// <reference lib="dom" />
import { http } from "./http.js";
import GameModes from "../shared/GameModes.js";
import type { Deck, DeckCard, Pack } from "./types/deck.js";

interface CachedValue {
    expiryTime?: number;
    valid?: boolean | undefined;
    extendedStatus?: string[];
}

interface ValidateOptions {
    packs?: Pack[];
    gameMode?: string;
    includeExtendedStatus?: boolean;
}

interface ValidateResult {
    valid: boolean | undefined;
    extendedStatus?: string[];
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 1; // 1 hour

// Server-side (lobby) cache: there's no localStorage in Node. Module-level, because a new
// DeckValidator is created per validation. Lives until the lobby restarts.
const serverCache = new Map<string, CachedValue>();

class ValidatorCache {
    updateCache(key: string, value: CachedValue) {
        value.expiryTime = Date.now() + CACHE_TTL_MS;

        if(typeof window === "undefined") {
            const now = Date.now();
            for(const [cachedKey, cached] of serverCache) {
                if(!cached.expiryTime || cached.expiryTime < now) {
                    serverCache.delete(cachedKey);
                }
            }
            serverCache.set(key, value);
            return;
        }

        const json = JSON.stringify(value);

        localStorage.setItem(key, json);
    }

    getCache(key: string): CachedValue | null {
        if(typeof window === "undefined") {
            const cached = serverCache.get(key);
            if(!cached) {
                return null;
            }
            if(!cached.expiryTime || cached.expiryTime < Date.now()) {
                serverCache.delete(key);
                return null;
            }
            return { ...cached };
        }

        const cachedValue = localStorage.getItem(key);
        if(!cachedValue) {
            return null;
        }

        const parsed = JSON.parse(cachedValue);
        if(!parsed.expiryTime) {
            localStorage.removeItem(key);
            return null;
        }
        if(parsed.expiryTime < Date.now()) {
            localStorage.removeItem(key);
            return null;
        }

        return parsed;
    }
}

class DeckValidator {
    packs: Pack[] | undefined;
    gameMode: string;
    cache: ValidatorCache;

    constructor(packs: Pack[] | undefined, gameMode: string) {
        this.packs = packs;
        this.gameMode = gameMode;
        this.cache = new ValidatorCache();
    }

    async validateDeck(deck: Deck): Promise<ValidateResult> {
        let allCards: DeckCard[] = (deck.provinceCards || []).concat(deck.dynastyCards || []).concat(deck.conflictCards || []).concat(deck.role || []).concat(deck.stronghold || []);
        let cardCountByName: Record<string, number> = {};
        allCards.forEach((cardQuantity: DeckCard) => {
            if(cardQuantity.card) {
                cardCountByName[cardQuantity.card.id] = 0;
                cardCountByName[cardQuantity.card.id] += cardQuantity.count;
            }
        });

        let mode = this.gameMode;
        if(mode === GameModes.Stronghold) {
            mode = "standard";
        }

        const body = {
            cards: cardCountByName,
            format: mode
        };

        const json = JSON.stringify(body);
        // Use btoa for browser compatibility (Buffer is Node.js only)
        const key = btoa(unescape(encodeURIComponent(json)));
        const cachedValue = this.cache.getCache(key);

        if(cachedValue) {
            return cachedValue as ValidateResult;
        }

        try {
            const res = await http.post<{ valid?: boolean; errors?: string[] }>("https://www.emeralddb.org/api/decklists/validate", body);
            const resultObj = {
                valid: res.data.valid,
                extendedStatus: res.data.errors
            };
            this.cache.updateCache(key, resultObj);
            return resultObj;
        } catch(_e) {
            return {
                valid: undefined,
                extendedStatus: ["Error Validating"]
            };
        }
    }
}

export default async function validateDeck(deck: Deck, options?: ValidateOptions) {
    options = Object.assign({ includeExtendedStatus: true }, options);

    let validator = new DeckValidator(options.packs, options.gameMode || "");
    let result = await validator.validateDeck(deck);

    if(!options.includeExtendedStatus) {
        const { extendedStatus: _extendedStatus, ...resultWithoutExtendedStatus } = result;
        return resultWithoutExtendedStatus;
    }

    return result;
}
