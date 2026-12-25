// Unusual pets (#1949): once in a hundred hatchings a pet comes out with a TF2
// Unusual effect, whatever its rarity. The effect is the copy's own, kept in
// `InventoryItem.unusual` like a title's (../unusual-effects), so it stays with
// the pet in every trade, gift and sale.
//
// The published odds and the server's roll read the chance from here. Free of
// the effect list (./unusual-list, server only): web and native import it.

/** Chance in percent that a hatched pet is Unusual, the same for every rarity. */
export const UNUSUAL_PET_CHANCE_PCT = 1;

export interface LeftOutEffect {
	/** TF2's effect id. */
	id: number;
	name: string;
	why: string;
}

/**
 * The hat effects no pet gets. A pet gets hat effects alone: taunt effects play
 * around a dancing player's feet and would hide a pet, and a weapon effect
 * exists only for the model of its weapon.
 */
export const LEFT_OUT_PET_EFFECTS: readonly LeftOutEffect[] = [
	{
		id: 12,
		name: "Massed Flies",
		why: "it would look like a pet nobody cares for",
	},
	{
		id: 20,
		name: "Map Stamps",
		why: "TF2 only gives it to players who supported a map",
	},
	{
		id: 28,
		name: "Genteel Smoke",
		why: "it is the smoke at the end of a pipe",
	},
];
