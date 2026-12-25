// The eight taunt slots of a class (#2014), as TF2 has them: slot 3 is what
// "!taunt 3" plays in game. The first one is called plain "taunt": it was the
// only one before, and older links and saved loadouts open in it. No React
// here.

export const TAUNT_SLOTS = [
	"taunt",
	"taunt2",
	"taunt3",
	"taunt4",
	"taunt5",
	"taunt6",
	"taunt7",
	"taunt8",
] as const;

export type TauntSlot = (typeof TAUNT_SLOTS)[number];

export const isTauntSlot = (slot: string): slot is TauntSlot =>
	(TAUNT_SLOTS as readonly string[]).includes(slot);

/** The slot's number in game, 1 to 8. */
export const tauntPlace = (slot: TauntSlot): number =>
	TAUNT_SLOTS.indexOf(slot) + 1;

/** The slot with this number; a saved taunt without one is in the first. */
export const tauntSlotAt = (place = 1): TauntSlot | undefined =>
	TAUNT_SLOTS[place - 1];
