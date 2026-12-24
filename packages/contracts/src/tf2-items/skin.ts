// Weapon skins, war paints and wears of TF2 items, one shape for the Outpost
// (tf2-trading/item-spec.ts) and the loadout builder
// (tf2-creations/loadout-item.ts), and the files the TF2 item data job
// publishes them in (#1404, #1405).
//
// A skinned weapon is its normal weapon (`defindex`, such as the Scattergun)
// with a `skin` and a `wear` beside it. Older skins with a definition index
// of their own are turned into that pair when they are read
// (`skinsFileSchema.legacy`). A war paint is an item of its own: its tool's
// `defindex` with the same two fields.

import { z } from "zod";

const MAX_SKIN_ID = 1_000_000;

/** A skin: the paint kit id of the game files (`paintkit_proto_def_index`). */
export const skinSchema = z.number().int().min(0).max(MAX_SKIN_ID);

/** The five wears, best first. */
export const WEARS = [1, 2, 3, 4, 5] as const;
export const wearSchema = z.literal(WEARS);
export type Wear = z.infer<typeof wearSchema>;

export const WEAR_NAMES: Readonly<Record<Wear, string>> = {
	1: "Factory New",
	2: "Minimal Wear",
	3: "Field-Tested",
	4: "Well-Worn",
	5: "Battle Scarred",
};

/** The game stores a wear as 0.2, 0.4, 0.6, 0.8 or 1 (`set_item_texture_wear`). */
const WEAR_STEPS = 5;

/** The wear of a Steam item's decimal wear; undefined when it is not one. */
export function wearFromDecimal(value: number): Wear | undefined {
	return WEARS.find((wear) => wear === Math.round(value * WEAR_STEPS));
}

/** Skin grades, lowest first. */
export const SKIN_GRADES = [
	"civilian",
	"freelance",
	"mercenary",
	"commando",
	"assassin",
	"elite",
] as const;
export const skinGradeSchema = z.enum(SKIN_GRADES);
export type SkinGrade = z.infer<typeof skinGradeSchema>;

/** Items an unusual effect can belong to. */
export const EFFECT_KINDS = ["hat", "weapon", "taunt"] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];

/* ----------------------------- published files ---------------------------- */

export const SKINS_FILE = "skins.json";
export const TAUNTS_FILE = "taunts.json";
export const UNUSUALS_FILE = "unusuals.json";

const defindex = z.number().int().min(0);
/** A picture's path under the asset folder; null while there is none. */
const picture = z.string().min(1).nullable();

/** One skin in skins.json. */
export const skinEntrySchema = z.object({
	grade: skinGradeSchema.nullable(),
	name: z.string().min(1),
	picture,
	/** Its picture on one weapon, by the weapon's defindex, where there is one. */
	pictures: z.record(z.string(), z.string().min(1)).optional(),
	/** The war paint tool's defindex, when it exists as a war paint. */
	warPaint: defindex.optional(),
	/** The normal weapons it exists on. */
	weapons: z.array(defindex),
	wears: z.array(wearSchema).min(1),
});
export type SkinEntry = z.infer<typeof skinEntrySchema>;

/** skins.json. */
export const skinsFileSchema = z.object({
	/** Older skins by their own defindex: the normal weapon and the skin. */
	legacy: z.record(
		z.string(),
		z.object({ skin: skinSchema, weapon: defindex })
	),
	/** By skin id. */
	skins: z.record(z.string(), skinEntrySchema),
	v: z.literal(1),
});
export type SkinsFile = z.infer<typeof skinsFileSchema>;

/** taunts.json: taunts by defindex; `classes` as in items-<class>.json. */
export const tauntsFileSchema = z.object({
	items: z.record(
		z.string(),
		z.object({
			classes: z.array(z.string().min(1)).min(1),
			name: z.string().min(1),
			picture,
			/** The classes that have a prop in it (a banjo, a scooter), which
			 * the 3D merc plays without. Left out when none has. */
			props: z.array(z.string().min(1)).optional(),
		})
	),
	v: z.literal(1),
});
export type TauntsFile = z.infer<typeof tauntsFileSchema>;

/** unusuals.json: effect names by effect id, one list per kind of item. */
export const unusualsFileSchema = z.object({
	hat: z.record(z.string(), z.string().min(1)),
	taunt: z.record(z.string(), z.string().min(1)),
	v: z.literal(1),
	weapon: z.record(z.string(), z.string().min(1)),
});
export type UnusualsFile = z.infer<typeof unusualsFileSchema>;

/* ----------------------------- shared control ----------------------------- */

/** What the shared skin, wear and effect control reads and gives back. */
export interface ItemLook {
	/** Unusual effect id: `effect` on a listing, `unusual` in a loadout. */
	effect?: number;
	skin?: number;
	wear?: Wear;
}
