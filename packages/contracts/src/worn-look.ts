/**
 * "Worn in game" (`/api/worn-look`): what a player last wore as each class,
 * reported by the titan.tf game servers (game event `players.look`). The
 * profile draws it as a 3D card; a player can keep it to themselves.
 */
import { z } from "zod";

import { wardrobeLoadoutSchema } from "./wardrobe";

export const WORN_CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
] as const;
export type WornClass = (typeof WORN_CLASSES)[number];

export const wornItemSchema = z.object({
	/** TF2 item definition index. */
	def: z.number().int(),
	/** Unusual effect (TF2 particle id). */
	effect: z.number().int().nullable(),
	/** Model path under `models/` without `.mdl`: tells which style is worn. */
	model: z.string().nullable(),
	/** Paint colour 0xRRGGBB, as the player's team wears it. */
	paint: z.number().int().nullable(),
	quality: z.number().int().nullable(),
	style: z.number().int().nullable(),
});
export type WornItem = z.infer<typeof wornItemSchema>;

export const wornClassLookSchema = z.object({
	class: z.enum(WORN_CLASSES),
	items: z.array(wornItemSchema),
	/** When a server first saw this look. */
	seenAt: z.string(),
	team: z.enum(["red", "blu"]),
});
export type WornClassLook = z.infer<typeof wornClassLookSchema>;

export const wornLooksSchema = z.object({
	/** The player keeps the card to themselves; only they get `looks` then. */
	hidden: z.boolean(),
	/** Newest first. Empty: there is no card. */
	looks: z.array(wornClassLookSchema),
	/** The Wardrobe items the figure wears on top; absent when none are. */
	wardrobe: wardrobeLoadoutSchema.optional(),
});
export type WornLooks = z.infer<typeof wornLooksSchema>;

export const wornHideBodySchema = z.object({ hidden: z.boolean() });
export type WornHideBody = z.infer<typeof wornHideBodySchema>;

export const wornHideResultSchema = z.object({ hidden: z.boolean() });
export type WornHideResult = z.infer<typeof wornHideResultSchema>;
