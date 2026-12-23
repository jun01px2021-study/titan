// TF2's Halloween spells, as a loadout item can hold them (#1726). A cosmetic
// takes one paint spell, one set of footprints and Voices from Below; a
// weapon takes Exorcism and the spell made for its class and slot. Each is
// one item attribute with a value, which is all the game needs.

import type { TfClass } from "./common";

interface SpellFit {
	/** Every class when absent. */
	classes?: readonly TfClass[];
	slots: readonly string[];
}

interface Spell {
	/** The TF2 attribute it sets; an item holds one spell per attribute. */
	attribute: number;
	/** Its one character in a loadout link. Never reuse one. */
	code: string;
	fits: SpellFit;
	/** What a saved loadout stores. Never rename one. */
	id: string;
	name: string;
	value: number;
}

const COSMETIC: SpellFit = { slots: ["cosmetic"] };
const PAINT = 1004;
const FOOTPRINTS = 1005;
const PUMPKIN_BOMBS = 1007;

const SPELLS = [
	{
		attribute: PAINT,
		code: "a",
		fits: COSMETIC,
		id: "die-job",
		name: "Die Job",
		value: 0,
	},
	{
		attribute: PAINT,
		code: "b",
		fits: COSMETIC,
		id: "chromatic-corruption",
		name: "Chromatic Corruption",
		value: 1,
	},
	{
		attribute: PAINT,
		code: "c",
		fits: COSMETIC,
		id: "putrescent-pigmentation",
		name: "Putrescent Pigmentation",
		value: 2,
	},
	{
		attribute: PAINT,
		code: "d",
		fits: COSMETIC,
		id: "spectral-spectrum",
		name: "Spectral Spectrum",
		value: 3,
	},
	{
		attribute: PAINT,
		code: "e",
		fits: COSMETIC,
		id: "sinister-staining",
		name: "Sinister Staining",
		value: 4,
	},
	{
		attribute: FOOTPRINTS,
		code: "f",
		fits: COSMETIC,
		id: "team-spirit-footprints",
		name: "Team Spirit Footprints",
		value: 1,
	},
	{
		attribute: FOOTPRINTS,
		code: "g",
		fits: COSMETIC,
		id: "headless-horseshoes",
		name: "Headless Horseshoes",
		value: 2,
	},
	{
		attribute: FOOTPRINTS,
		code: "h",
		fits: COSMETIC,
		id: "gangreen-footprints",
		name: "Gangreen Footprints",
		value: 8_421_376,
	},
	{
		attribute: FOOTPRINTS,
		code: "i",
		fits: COSMETIC,
		id: "corpse-gray-footprints",
		name: "Corpse Gray Footprints",
		value: 3_100_495,
	},
	{
		attribute: FOOTPRINTS,
		code: "j",
		fits: COSMETIC,
		id: "violent-violet-footprints",
		name: "Violent Violet Footprints",
		value: 5_322_826,
	},
	{
		attribute: FOOTPRINTS,
		code: "k",
		fits: COSMETIC,
		id: "rotten-orange-footprints",
		name: "Rotten Orange Footprints",
		value: 13_595_446,
	},
	{
		attribute: FOOTPRINTS,
		code: "l",
		fits: COSMETIC,
		id: "bruised-purple-footprints",
		name: "Bruised Purple Footprints",
		value: 8_208_497,
	},
	{
		attribute: 1006,
		code: "m",
		fits: COSMETIC,
		id: "voices-from-below",
		name: "Voices from Below",
		value: 1,
	},
	{
		attribute: 1009,
		code: "n",
		fits: { slots: ["primary", "secondary", "melee"] },
		id: "exorcism",
		name: "Exorcism",
		value: 1,
	},
	{
		attribute: PUMPKIN_BOMBS,
		code: "o",
		fits: { classes: ["soldier"], slots: ["primary"] },
		id: "squash-rockets",
		name: "Squash Rockets",
		value: 1,
	},
	{
		attribute: PUMPKIN_BOMBS,
		code: "p",
		fits: { classes: ["demoman"], slots: ["primary", "secondary"] },
		id: "gourd-grenades",
		name: "Gourd Grenades",
		value: 1,
	},
	{
		attribute: PUMPKIN_BOMBS,
		code: "q",
		fits: { classes: ["engineer"], slots: ["melee"] },
		id: "sentry-quad-pumpkins",
		name: "Sentry Quad-Pumpkins",
		value: 1,
	},
	{
		attribute: 1008,
		code: "r",
		fits: { classes: ["pyro"], slots: ["primary"] },
		id: "spectral-flame",
		name: "Spectral Flame",
		value: 1,
	},
] as const satisfies readonly Spell[];

export type SpellId = (typeof SPELLS)[number]["id"];
export type LoadoutSpell = Spell & { id: SpellId };

export const LOADOUT_SPELLS: readonly LoadoutSpell[] = SPELLS;

export const SPELL_IDS = SPELLS.map(({ id }) => id) as [SpellId, ...SpellId[]];

/** Paint, footprints and voices on a cosmetic. A weapon has two at most. */
export const MAX_ITEM_SPELLS = 3;

const BY_ID = new Map<string, LoadoutSpell>(
	LOADOUT_SPELLS.map((spell) => [spell.id, spell])
);

export const spellById = (id: string): LoadoutSpell | undefined =>
	BY_ID.get(id);

const spellFits = (
	{ fits }: LoadoutSpell,
	slot: string,
	tfClass: TfClass | null
): boolean =>
	fits.slots.includes(slot) &&
	(tfClass === null ||
		fits.classes === undefined ||
		fits.classes.includes(tfClass));

/** The spells an item in this slot of this class can hold. */
export const spellsFor = (tfClass: TfClass, slot: string): LoadoutSpell[] =>
	LOADOUT_SPELLS.filter((spell) => spellFits(spell, slot, tfClass));

/** Why an item can't hold these spells together; undefined when it can. The
 * class is null where it isn't known: then only the slot counts. */
export function spellProblem(
	tfClass: TfClass | null,
	slot: string,
	ids: readonly string[]
): string | undefined {
	const taken = new Set<number>();
	for (const id of ids) {
		const spell = BY_ID.get(id);
		if (!(spell && spellFits(spell, slot, tfClass))) {
			return `This item can't have ${spell?.name ?? id}`;
		}
		if (taken.has(spell.attribute)) {
			return `${spell.name} can't go with another spell of its kind`;
		}
		taken.add(spell.attribute);
	}
}
