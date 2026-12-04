import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import type { Deck } from "../../client/types/deck";

const post = vi.fn();
vi.mock("../../client/http.js", () => ({ http: { post } }));

const { default: validateDeck } = await import("../../client/deck-validator");

function deckWith(cardId: string): Deck {
    return { name: "Test", conflictCards: [{ count: 3, card: { id: cardId } }] } as unknown as Deck;
}

describe("validateDeck on the lobby server (no window)", () => {
    beforeEach(() => {
        post.mockReset();
        post.mockResolvedValue({ data: { valid: true, errors: [] } });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("asks EmeraldDB once for the same deck and format", async () => {
        const first = await validateDeck(deckWith("cached-card"), { gameMode: "emerald" });
        const second = await validateDeck(deckWith("cached-card"), { gameMode: "emerald" });

        expect(post).toHaveBeenCalledTimes(1);
        expect(first.valid).toBe(true);
        expect(second.valid).toBe(true);
    });

    it("asks again for a different format", async () => {
        await validateDeck(deckWith("format-card"), { gameMode: "emerald" });
        await validateDeck(deckWith("format-card"), { gameMode: "obsidian" });

        expect(post).toHaveBeenCalledTimes(2);
    });

    it("asks again once the entry is older than an hour", async () => {
        vi.useFakeTimers();
        await validateDeck(deckWith("expiring-card"), { gameMode: "emerald" });

        vi.advanceTimersByTime(1000 * 60 * 60 + 1);
        await validateDeck(deckWith("expiring-card"), { gameMode: "emerald" });

        expect(post).toHaveBeenCalledTimes(2);
    });

    it("doesn't cache a failed request", async () => {
        post.mockRejectedValueOnce(new Error("HTTP 429"));

        const failed = await validateDeck(deckWith("failing-card"), { gameMode: "emerald" });
        const retried = await validateDeck(deckWith("failing-card"), { gameMode: "emerald" });

        expect(failed.valid).toBeUndefined();
        expect(retried.valid).toBe(true);
        expect(post).toHaveBeenCalledTimes(2);
    });
});
