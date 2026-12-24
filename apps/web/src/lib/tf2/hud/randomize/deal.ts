// What one press of the HUD builder's Randomize works with (#1660): the parts
// it may change, the colours it deals, and the fonts it writes with.

import {
	type BuiltinFontId,
	type ElementStyle,
	type FontRole,
	type FontStyle,
	findScreen,
	type HudLayout,
	type PanelStyle,
	type ScreenId,
} from "@hype/tf-hud";
import type { HudDefaults } from "@hype/tf-hud/server";

import type { Dice } from "@/lib/randomize/dice";

import { type BoardElement, screenPanels } from "@/lib/tf2/hud/frames";
import { elementStyle, type Target, withBuiltin } from "@/lib/tf2/hud/layout";
import { ROLE_DEFAULTS } from "@/lib/tf2/hud/look";
import type { Palette } from "./palettes";

export const HUD_PARTS = [
	{ id: "colours", name: "Colours" },
	{ id: "fonts", name: "Fonts" },
	{ id: "positions", name: "Positions" },
	{ id: "health", name: "Health" },
	{ id: "ammo", name: "Ammo" },
	{ id: "meters", name: "Über and meters" },
	{ id: "killfeed", name: "Kill feed" },
	{ id: "crosshair", name: "Crosshair" },
	{ id: "damage", name: "Damage numbers" },
] as const;

export type HudPart = (typeof HUD_PARTS)[number]["id"];

export interface Deal {
	defaults: HudDefaults;
	dice: Dice;
	/** The parts the maker locked. */
	keep: ReadonlySet<HudPart>;
	palette: Palette;
	parts: ReadonlySet<HudPart>;
}

/** One part of the roll: the layout with that part dealt again. */
export type Step = (layout: HudLayout, deal: Deal) => HudLayout;

export const GAME: ScreenId = "game";

/** A panel of the game screen. */
export const on = (element: string, part?: string): Target => ({
	element,
	screen: GAME,
	...(part ? { part } : {}),
});

/** The game screen as the board lays it out. */
export const gamePanels = (
	layout: HudLayout,
	defaults: HudDefaults,
	ratio = 16 / 9
): BoardElement[] => screenPanels(findScreen(GAME), defaults, layout, ratio);

/** A game element in this style, or back at TF2's own without one. */
export function withElement(
	layout: HudLayout,
	element: string,
	style: ElementStyle | undefined
): HudLayout {
	const { [element]: _was, ...others } = layout.screens[GAME]?.elements ?? {};
	return {
		...layout,
		screens: {
			...layout.screens,
			[GAME]: { elements: { ...others, ...(style && { [element]: style }) } },
		},
	};
}

/**
 * An element with these parts, in the size TF2 gives it: the parts are made
 * for that. Its place and what else it has stay.
 */
export function withParts(
	layout: HudLayout,
	element: string,
	parts: Readonly<Record<string, PanelStyle>>
): HudLayout {
	const { placement, ...style } = elementStyle(layout, GAME, element) ?? {};
	const { x, y } = placement ?? {};
	return withElement(layout, element, {
		...style,
		parts,
		...(x || y
			? { placement: { ...(x ? { x } : {}), ...(y ? { y } : {}) } }
			: {}),
	});
}

/** The most fonts a layout holds. */
const MOST_FONTS = 8;

/** A layout with room for one more font: one TF2 has and nothing uses goes. */
function withRoom(layout: HudLayout): HudLayout {
	const used = JSON.stringify([layout.screens, layout.theme]);
	const spare = layout.fonts.find(
		({ id, kind }) => kind === "builtin" && !used.includes(`"${id}"`)
	);
	return spare
		? { ...layout, fonts: layout.fonts.filter((font) => font !== spare) }
		: layout;
}

interface Picked {
	id: string;
	layout: HudLayout;
}

/**
 * One of the fonts every TF2 has. A list full of the maker's own fonts keeps
 * them all, and the first of those writes instead.
 */
export function pickBuiltin(layout: HudLayout, font: BuiltinFontId): Picked {
	const has = layout.fonts.some(
		(source) => source.kind === "builtin" && source.builtin === font
	);
	const room =
		has || layout.fonts.length < MOST_FONTS ? layout : withRoom(layout);
	const [first] = room.fonts;
	return first && !has && room.fonts.length >= MOST_FONTS
		? { id: first.id, layout: room }
		: withBuiltin(room, font);
}

export const isUpload = (layout: HudLayout, id: string | undefined) =>
	layout.fonts.some((font) => font.id === id && font.kind === "upload");

/** The font a role is written in now. */
export function roleFont(layout: HudLayout, role: FontRole): Picked {
	const id = layout.theme.fonts[role];
	return id ? { id, layout } : pickBuiltin(layout, ROLE_DEFAULTS[role]);
}

/** A role's font in this style; a font of the maker's own there stays. */
export function writeWith(
	layout: HudLayout,
	role: FontRole,
	was: FontStyle | undefined,
	style: Omit<FontStyle, "font">
): { font: FontStyle; layout: HudLayout } {
	const own = was && isUpload(layout, was.font) ? was.font : undefined;
	const picked = own ? { id: own, layout } : roleFont(layout, role);
	return { font: { font: picked.id, ...style }, layout: picked.layout };
}
