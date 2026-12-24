/**
 * Schemas of a member's own profile theme (#1783): the look on a player
 * reference and the look a designer page sends. Types and rules are zod free
 * in ./theme-look.
 */
import { z } from "zod";

import { FLAIR_ITEM_ID_MAX } from "./flair-catalog";
import { THEME_FONTS } from "./theme-fonts";
import {
	SITE_FONT,
	THEME_FONT_LIMITS,
	THEME_FONT_WEIGHTS,
	type ThemeFontPart,
} from "./theme-lettering";
import { THEME_MOTIONS, THEME_ZOOM_MAX } from "./theme-look";

const hexSchema = z.string().regex(/^#[0-9a-f]{6}$/, "Invalid colour");

const paletteSchema = z.object({
	button: hexSchema,
	card: hexSchema,
	page: hexSchema,
	text: hexSchema,
});

const blendSchema = z.object({ from: hexSchema, to: hexSchema });

const cropSchema = z.object({
	x: z.number().min(0).max(100),
	y: z.number().min(0).max(100),
	zoom: z.number().min(1).max(THEME_ZOOM_MAX),
});

const pieceSchema = z.string().min(1).max(FLAIR_ITEM_ID_MAX).optional();

const piecesSchema = z.object({
	backdrop: pieceSchema,
	banner: pieceSchema,
	effect: pieceSchema,
	frame: pieceSchema,
	nameStyle: pieceSchema,
	nameplate: pieceSchema,
});

const blendSceneSchema = z.object({
	angle: z.number().min(0).max(360),
	day: blendSchema,
	kind: z.literal("blend"),
	night: blendSchema,
});

const sentPictureSchema = z.object({
	desktop: cropSchema,
	kind: z.literal("picture"),
	phone: cropSchema,
	upload: z.string().regex(/^[0-9a-f]{32}$/, "Invalid picture"),
});

const readySceneSchema = z.object({
	id: z.string().min(1).max(FLAIR_ITEM_ID_MAX),
	kind: z.literal("ready"),
});

const themeSceneSchema = z.object({
	kind: z.literal("theme"),
	theme: z.string().min(1).max(FLAIR_ITEM_ID_MAX),
});

const whole = ([min, max]: readonly [number, number]) =>
	z.number().int().min(min).max(max);

const fontSchema = (part: ThemeFontPart) =>
	z.object({
		id: z.string().min(1).max(24),
		size: whole(THEME_FONT_LIMITS[part].size),
		spacing: whole(THEME_FONT_LIMITS[part].spacing),
		weight: whole(THEME_FONT_WEIGHTS),
	});

const fontsSchema = z.object({
	head: fontSchema("head").optional(),
	text: fontSchema("text").optional(),
});

const isFont = (id: string | undefined) =>
	id === undefined ||
	id === SITE_FONT ||
	THEME_FONTS.some((font) => font.id === id);

const base = {
	day: paletteSchema,
	fonts: fontsSchema.optional(),
	motion: z.enum(THEME_MOTIONS),
	night: paletteSchema,
	pieces: piecesSchema,
};

/** A look as the API answers it: a picture has its public address. */
export const themeLookSchema = z
	.object({
		...base,
		scene: z.discriminatedUnion("kind", [
			blendSceneSchema,
			sentPictureSchema.extend({ url: z.string() }),
			readySceneSchema,
			themeSceneSchema,
		]),
	})
	.meta({ id: "ThemeLook" });

/** A look as it is sent: a picture is named by its upload id only. */
export const themeLookInputSchema = z.object({
	...base,
	fonts: fontsSchema
		.refine(({ head, text }) => isFont(head?.id) && isFont(text?.id), {
			message: "Unknown font",
		})
		.optional(),
	scene: z.discriminatedUnion("kind", [
		blendSceneSchema,
		sentPictureSchema,
		readySceneSchema,
		themeSceneSchema,
	]),
});
export type ThemeLookInput = z.infer<typeof themeLookInputSchema>;

/** The worn design on a player reference (`flair.own`). */
export const ownThemeSchema = z
	.object({
		id: z.string(),
		look: themeLookSchema,
	})
	.meta({ id: "OwnTheme" });
