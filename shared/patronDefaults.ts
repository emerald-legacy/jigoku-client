// Default patron cosmetics, shared by the lobby server (profile defaults) and the
// client (fallbacks when a stored value is missing or unknown).

export const DEFAULT_DIAL = "wood/default"; // free default rendered for everyone
export const DEFAULT_PATRON_DIAL = "nacre/default"; // patron default; also shown for a patron whose pick isn't transmitted
export const DEFAULT_TOKENS = "default";
export const DEFAULT_RINGS = "default";

export const defaultPatronSettings = {
    dial: DEFAULT_DIAL,
    tokens: DEFAULT_TOKENS,
    rings: DEFAULT_RINGS,
    usePromos: false
};
