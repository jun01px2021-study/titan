// How big the moment is when a pet comes out of its egg (#1997): the rarer
// the pet, the longer it stands there, the more confetti and the better the
// sound. The stage (hatch-stage.tsx) draws it and hatch.css times it.
import type { PetRarity } from "@hype/contracts/pets/genes";

import type { SfxName } from "@/lib/sfx";

/** The egg wobbles and cracks, the pet stands there, the result is read. */
export type HatchPhase = "done" | "egg" | "pet";

/** When the egg is knocked from inside; hatch.css cracks it at the same time. */
export const HATCH_KNOCKS_MS = [500, 1050, 1600] as const;
/** When it bursts. */
export const HATCH_EGG_MS = 2200;

const HOLD_MS = 1500;
const HOLD_STEP_MS = 250;

interface HatchMoment {
	/** Pieces of confetti. */
	confetti: number;
	/** How long the pet stands there before the result is shown. */
	holdMs: number;
	/** Rays of light turn behind it. */
	rays: boolean;
	sound: SfxName;
	/** 0 for Common to 5 for Mythic. */
	step: number;
}

type Look = Omit<HatchMoment, "holdMs">;

const LOOKS: Readonly<Record<PetRarity, Look>> = {
	Common: { confetti: 0, rays: false, sound: "reveal", step: 0 },
	Epic: { confetti: 32, rays: true, sound: "revealHigh", step: 3 },
	Legendary: { confetti: 44, rays: true, sound: "revealHigh", step: 4 },
	Mythic: { confetti: 60, rays: true, sound: "revealTop", step: 5 },
	Rare: { confetti: 20, rays: true, sound: "reveal", step: 2 },
	Uncommon: { confetti: 12, rays: false, sound: "reveal", step: 1 },
};

/** An Unusual pet (#1949) is one in a hundred: it gets the biggest moment. */
export function hatchMoment(rarity: PetRarity, unusual: boolean): HatchMoment {
	const look = LOOKS[unusual ? "Mythic" : rarity];
	return { ...look, holdMs: HOLD_MS + look.step * HOLD_STEP_MS };
}

/** The biggest a pet can be, in percent; it fills its picture's box. */
export const PET_SIZE_BIGGEST = 125;

const VOWEL = /^[aeiou]/i;

/** "a" or "an", for the word after it. */
export const articleOf = (word: string): string =>
	VOWEL.test(word) ? "an" : "a";
