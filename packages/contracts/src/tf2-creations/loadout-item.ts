// One item of a saved TF2 loadout and the rules a list of them follows
// without the item catalog: one item per weapon slot, eight taunts in numbered
// slots (#2014), at most three cosmetics, each item once, Australium, Festive
// and killstreaks only on weapons, spells only where they go, Strange Parts
// only on Strange weapons.
// The builder checks these before sending; the server adds the catalog checks
// (the item exists for the class, in its slot, with a skin, wear and effect it
// can have).

import { z } from "zod";

import { KILLSTREAK_EFFECTS, KILLSTREAK_SHEENS } from "../player-setting-types";
import { MAX_STRANGE_PARTS, strangePart } from "../strange-parts";
import { skinSchema, wearSchema } from "../tf2-items/skin";
import { qualitySchema } from "../tf2-trading/item-spec";
import type { TfClass } from "./common";
import { MAX_ITEM_SPELLS, SPELL_IDS, spellProblem } from "./spells";

/** Item slots as the item catalog names them, and the taunt (taunts.json). A
 * class wears up to three cosmetics. */
export const LOADOUT_SLOTS = [
	"primary",
	"secondary",
	"melee",
	"pda",
	"pda2",
	"building",
	"cosmetic",
	"taunt",
] as const;
export const loadoutSlotSchema = z.enum(LOADOUT_SLOTS);
export type LoadoutSlot = z.infer<typeof loadoutSlotSchema>;

const KEPT_SLOTS = ["primary", "secondary", "melee"] as const;
const SPY_KEPT_SLOTS = ["secondary", "building", "melee"] as const;

/** The slot a weapon kept in MvM takes, from its place 0 to 2: the Spy's
 * revolver is his secondary, and his sapper a building. */
export const keptWeaponSlot = (
	tfClass: TfClass,
	place: number
): LoadoutSlot | undefined =>
	(tfClass === "spy" ? SPY_KEPT_SLOTS : KEPT_SLOTS)[place];

/** Slots that can hold an Australium or Festive weapon. */
export const WEAPON_SLOTS: readonly LoadoutSlot[] = [
	"primary",
	"secondary",
	"melee",
];
export const MAX_COSMETICS = 3;
/** As many as TF2's own taunt menu has. */
export const MAX_TAUNTS = 8;
export const MAX_LOADOUT_ITEMS =
	LOADOUT_SLOTS.length - 2 + MAX_COSMETICS + MAX_TAUNTS;

const MAX_DEFINDEX = 1_000_000;
const MAX_PAINT = 0xff_ff_ff;
const MAX_EFFECT_ID = 100_000;
const MAX_STYLE = 64;
/** TF2 numbers what parts count with 10 bits. */
const MAX_PART = 1023;
const MAX_KILLSTREAK = 3;
/** The lowest killstreak that shines: Specialized. */
const SHEEN_KILLSTREAK = 2;
/** The last sheen TF2 has; KILLSTREAK_SHEENS names them by id, 0 for none. */
const MAX_SHEEN = KILLSTREAK_SHEENS.length - 1;
/** The first killstreaker's id in TF2, Fire Horns: the one after "Off" in
 * KILLSTREAK_EFFECTS. */
const FIRST_KILLSTREAKER = 2002;

/** The eye effects of a Professional killstreak, by TF2's id. */
export const KILLSTREAKERS: readonly { id: number; name: string }[] =
	KILLSTREAK_EFFECTS.slice(1).map((name, index) => ({
		id: FIRST_KILLSTREAKER + index,
		name,
	}));
const LAST_KILLSTREAKER = FIRST_KILLSTREAKER + KILLSTREAKERS.length - 1;

export const killstreakerName = (id: number): string | undefined =>
	KILLSTREAKERS[id - FIRST_KILLSTREAKER]?.name;

export const loadoutItemSchema = z
	.object({
		australium: z.boolean().optional(),
		defindex: z.number().int().min(0).max(MAX_DEFINDEX),
		festive: z.boolean().optional(),
		/** 1 Killstreak, 2 Specialized, 3 Professional. */
		killstreak: z.number().int().min(1).max(MAX_KILLSTREAK).optional(),
		/** A Professional killstreak's eye effect, by TF2's id. */
		killstreaker: z
			.number()
			.int()
			.min(FIRST_KILLSTREAKER)
			.max(LAST_KILLSTREAKER)
			.optional(),
		/** Paint as a 24 bit RGB colour, the way TF2 stores it. */
		paint: z.number().int().min(0).max(MAX_PAINT).optional(),
		/** A Strange weapon's parts by TF2's number (../strange-parts.ts), in the
		 * player's order. None saved: the default ones; an empty list: no parts. */
		parts: z
			.array(z.number().int().min(1).max(MAX_PART))
			.max(MAX_STRANGE_PARTS)
			.optional(),
		/** The number of a taunt's slot, 2 to 8. None: slot 1, where the one taunt
		 * of a loadout from before #2014 is. */
		place: z.number().int().min(2).max(MAX_TAUNTS).optional(),
		/** Any TF2 quality on any item (#1886). None: Unusual with an effect, else
		 * Unique. A Strange weapon counts its kills on Titan's servers. */
		quality: qualitySchema.optional(),
		/** Killstreak sheen by its id in KILLSTREAK_SHEENS. */
		sheen: z.number().int().min(1).max(MAX_SHEEN).optional(),
		/** Weapon skin: its paint kit id (tf2-items/skin.ts). */
		skin: skinSchema.optional(),
		slot: loadoutSlotSchema,
		/** Halloween spells (./spells). */
		spells: z.array(z.enum(SPELL_IDS)).min(1).max(MAX_ITEM_SPELLS).optional(),
		style: z.number().int().min(0).max(MAX_STYLE).optional(),
		/** Unusual effect id from the effects list. */
		unusual: z.number().int().min(1).max(MAX_EFFECT_ID).optional(),
		/** The skin's wear, 1 Factory New to 5 Battle Scarred. */
		wear: wearSchema.optional(),
	})
	.strict();
export type LoadoutItem = z.infer<typeof loadoutItemSchema>;

export type Killstreak = Pick<
	LoadoutItem,
	"killstreak" | "killstreaker" | "sheen"
>;

/** What an item keeps of a killstreak: nothing on a cosmetic or a taunt, a
 * sheen only from a Specialized killstreak up and a killstreaker only on a
 * Professional one, when TF2 has them. */
export function killstreakFor(
	slot: LoadoutSlot,
	{ killstreak, killstreaker, sheen }: Killstreak
): Killstreak {
	if (!killstreak || slot === "cosmetic" || slot === "taunt") {
		return {};
	}
	const shines =
		sheen !== undefined &&
		sheen >= 1 &&
		sheen <= MAX_SHEEN &&
		killstreak >= SHEEN_KILLSTREAK;
	const burns =
		killstreaker !== undefined &&
		killstreakerName(killstreaker) !== undefined &&
		killstreak === MAX_KILLSTREAK;
	return {
		killstreak,
		...(shines && { sheen }),
		...(burns && { killstreaker }),
	};
}

/** What an item says of a killstreak it cannot have. */
function killstreakProblem(item: LoadoutItem): string | undefined {
	const kept = killstreakFor(item.slot, item);
	if (kept.killstreak !== item.killstreak) {
		return "Only weapons can have a killstreak";
	}
	if (kept.sheen !== item.sheen) {
		return "A sheen needs a Specialized or Professional Killstreak";
	}
	return kept.killstreaker === item.killstreaker
		? undefined
		: "A killstreaker needs a Professional Killstreak";
}

/** A weapon that counts its kills, and what its parts say (#1886, #1911). */
export const isStrangeWeapon = ({
	quality,
	slot,
}: Pick<LoadoutItem, "quality" | "slot">): boolean =>
	quality === "strange" && WEAPON_SLOTS.includes(slot);

/** What an item says of Strange Parts it cannot have. */
function partsProblem(item: LoadoutItem): string | undefined {
	if (!item.parts) {
		return;
	}
	if (!isStrangeWeapon(item)) {
		return "Only Strange weapons can have Strange Parts";
	}
	if (new Set(item.parts).size !== item.parts.length) {
		return "Each Strange Part goes on once";
	}
	return item.parts.every(strangePart)
		? undefined
		: "Titan's servers do not count this Strange Part";
}

/** The slot by the name a refusal gives it: "melee", "taunt 3". */
const slotName = ({ place = 1, slot }: LoadoutItem): string =>
	slot === "taunt" ? `taunt ${place}` : slot;

/** What an item says of a slot that has no room after the items `before` it. */
function slotProblem(
	item: LoadoutItem,
	before: readonly LoadoutItem[]
): string | undefined {
	if (item.place !== undefined && item.slot !== "taunt") {
		return "Only taunts have a slot number";
	}
	const name = slotName(item);
	const taken = before.filter((other) => slotName(other) === name).length;
	if (item.slot === "cosmetic") {
		return taken >= MAX_COSMETICS
			? `At most ${MAX_COSMETICS} cosmetics`
			: undefined;
	}
	return taken > 0 ? `The ${name} slot is taken` : undefined;
}

/** What is wrong with an item by itself, wherever it is worn. */
export function loadoutItemProblems(item: LoadoutItem): string[] {
	const isWeapon = WEAPON_SLOTS.includes(item.slot);
	return [
		!isWeapon && (item.australium || item.festive)
			? "Only weapons can be Australium or Festive"
			: undefined,
		killstreakProblem(item),
		spellProblem(null, item.slot, item.spells ?? []),
		partsProblem(item),
	].filter((problem) => problem !== undefined);
}

/** Slot and attribute rules that need no catalog. */
export function findLoadoutItemProblems(
	items: readonly LoadoutItem[]
): { index: number; message: string }[] {
	const problems: { index: number; message: string }[] = [];
	const seenDefindex = new Set<number>();
	for (const [index, item] of items.entries()) {
		if (seenDefindex.has(item.defindex)) {
			problems.push({ index, message: "This item is already worn" });
		}
		seenDefindex.add(item.defindex);
		const noRoom = slotProblem(item, items.slice(0, index));
		if (noRoom) {
			problems.push({ index, message: noRoom });
		}
		for (const message of loadoutItemProblems(item)) {
			problems.push({ index, message });
		}
	}
	return problems;
}

export const loadoutItemsSchema = z
	.array(loadoutItemSchema)
	.max(MAX_LOADOUT_ITEMS)
	.superRefine((items, ctx) => {
		for (const problem of findLoadoutItemProblems(items)) {
			ctx.addIssue({
				code: "custom",
				message: problem.message,
				path: [problem.index],
			});
		}
	});
