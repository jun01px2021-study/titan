/**
 * Schemas of a member's own profile theme (#1783): the look on a player
 * reference and the look a designer page sends. Types and rules are zod free
 * in ./theme-look.
 */
import { z } from "zod";

import { FLAIR_ITEM_ID_MAX } from "./flair-catalog";
import { THEME_EFFECTS } from "./theme-effects";
import { THEME_FONTS } from "./theme-fonts";
import {
	SITE_FONT,
	THEME_FONT_LIMITS,
	THEME_FONT_WEIGHTS,
	type ThemeFontPart,
} from "./theme-lettering";
import {
	THEME_BLEND_MID_MAX,
	THEME_MOTIONS,
	THEME_ZOOM_MAX,
} from "./theme-look";
import {
	CARD_STYLES,
	THEME_CARD_LIMITS,
	THEME_LAYOUTS,
	THEME_MOVES,
} from "./theme-parts";
import {
	THEME_EFFECT_LIMITS,
	THEME_EFFECTS_MAX,
	THEME_FINISH_LIMITS,
} from "./theme-scenery";
import { DRAWN_SCENES, THEME_PATTERNS } from "./theme-scenes";

const hexSchema = z.string().regex(/^#[0-9a-f]{6}$/, "Invalid colour");

const paletteSchema = z.object({
	bar: hexSchema.optional(),
	border: hexSchema.optional(),
	button: hexSchema,
	card: hexSchema,
	heading: hexSchema.optional(),
	link: hexSchema.optional(),
	page: hexSchema,
	quiet: hexSchema.optional(),
	text: hexSchema,
});

const blendSchema = z.object({
	from: hexSchema,
	mid: z.array(hexSchema).max(THEME_BLEND_MID_MAX).optional(),
	to: hexSchema,
});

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

const drawnSceneSchema = z.object({
	id: z.string().min(1).max(24),
	kind: z.literal("drawn"),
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

const finishSchema = z.object({
	blur: whole(THEME_FINISH_LIMITS.blur).optional(),
	dark: whole(THEME_FINISH_LIMITS.dark).optional(),
	depth: whole(THEME_FINISH_LIMITS.depth).optional(),
	pattern: z
		.object({
			amount: whole(THEME_FINISH_LIMITS.pattern),
			color: hexSchema,
			id: z.string().min(1).max(24),
			size: whole(THEME_FINISH_LIMITS.patternSize),
		})
		.optional(),
	tint: z
		.object({ amount: whole(THEME_FINISH_LIMITS.tint), color: hexSchema })
		.optional(),
});

const effectSchema = z.object({
	amount: whole(THEME_EFFECT_LIMITS.amount),
	color: hexSchema.optional(),
	direction: whole(THEME_EFFECT_LIMITS.direction),
	id: z.string().min(1).max(24),
	size: whole(THEME_EFFECT_LIMITS.size),
	speed: whole(THEME_EFFECT_LIMITS.speed),
});

const cardsSchema = z.object({
	alpha: whole(THEME_CARD_LIMITS.alpha),
	blur: whole(THEME_CARD_LIMITS.blur),
	border: whole(THEME_CARD_LIMITS.border),
	corners: whole(THEME_CARD_LIMITS.corners),
	page: whole(THEME_CARD_LIMITS.page),
	shadow: whole(THEME_CARD_LIMITS.shadow),
	style: z.enum(CARD_STYLES),
});

const movesSchema = z.object({
	button: z.enum(THEME_MOVES.button).optional(),
	card: z.enum(THEME_MOVES.card).optional(),
	entrance: z.enum(THEME_MOVES.entrance).optional(),
});

const layoutSchema = z.object({
	banner: z.enum(THEME_LAYOUTS.banner).optional(),
	place: z.enum(THEME_LAYOUTS.place).optional(),
	shape: z.enum(THEME_LAYOUTS.shape).optional(),
});

const isIn =
	(list: readonly { id: string }[]) =>
	(id: string): boolean =>
		list.some((item) => item.id === id);
const isEffect = isIn(THEME_EFFECTS);
const isPattern = isIn(THEME_PATTERNS);
const isDrawnScene = isIn(DRAWN_SCENES);

const isFont = (id: string | undefined) =>
	id === undefined ||
	id === SITE_FONT ||
	THEME_FONTS.some((font) => font.id === id);

const base = {
	cards: cardsSchema.optional(),
	day: paletteSchema,
	effects: z.array(effectSchema).max(THEME_EFFECTS_MAX).optional(),
	finish: finishSchema.optional(),
	fonts: fontsSchema.optional(),
	layout: layoutSchema.optional(),
	motion: z.enum(THEME_MOTIONS),
	moves: movesSchema.optional(),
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
			drawnSceneSchema,
			themeSceneSchema,
		]),
	})
	.meta({ id: "ThemeLook" });

/** A look as it is sent: a picture is named by its upload id only. */
export const themeLookInputSchema = z.object({
	...base,
	effects: z
		.array(
			effectSchema.refine(({ id }) => isEffect(id), {
				message: "Unknown effect",
			})
		)
		.max(THEME_EFFECTS_MAX)
		.optional(),
	finish: finishSchema
		.refine(({ pattern }) => !pattern || isPattern(pattern.id), {
			message: "Unknown pattern",
		})
		.optional(),
	fonts: fontsSchema
		.refine(({ head, text }) => isFont(head?.id) && isFont(text?.id), {
			message: "Unknown font",
		})
		.optional(),
	scene: z.discriminatedUnion("kind", [
		blendSceneSchema,
		sentPictureSchema,
		readySceneSchema,
		drawnSceneSchema.refine(({ id }) => isDrawnScene(id), {
			message: "Unknown scene",
		}),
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

/** The font and the moving effect of a single piece (#1630), from the same lists. */
export const pieceFontSchema = fontSchema("head").refine(({ id }) =>
	isFont(id)
);
export const pieceEffectSchema = effectSchema.refine(({ id }) => isEffect(id));
