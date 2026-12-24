// The query keys of the account's loadouts that a screen without the loadout
// code needs too: clearing a preset or using another one changes what is worn.

export const LOADOUTS_KEY = ["tf2", "loadouts"] as const;

/** What each class wears in a loadout preset; the preset's number follows. */
export const PRESET_LOADOUTS_KEY = [...LOADOUTS_KEY, "preset"] as const;
