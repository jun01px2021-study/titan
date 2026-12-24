// What the theme designer (#1783) does with a look: how one starts, when two
// are the same, how a picture is moved, and a random one. No React, no DOM.
import {
	type FlairItem,
	type FlairLoadout,
	flairOfKind,
	isKnownPiece,
	shownFlair,
	THEME_FLAIR,
} from "@hype/contracts/flair-catalog";
import {
	THEME_COVERS,
	type ThemeCover,
	themePieceId,
} from "@hype/contracts/flair-themes";
import type { ThemeDesign } from "@hype/contracts/theme-designs";
import {
	cleanLook,
	READY_SCENES,
	type ReadyScene,
	THEME_MOTIONS,
	THEME_ZOOM_MAX,
	type ThemeCrop,
	type ThemeLook,
	type ThemeMotion,
	type ThemePalette,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import { contrastOf } from "@hype/contracts/theme-readable";

import {
	flairSlug,
	wornDesign,
	wornTheme,
} from "@/components/flair/flair-model";
import { MOTION_LAYERS } from "@/components/flair/own-theme";

/** The same limit as THEME_DESIGN_NAME_MAX, whose file brings zod along. */
export const DESIGN_NAME_MAX = 40;
const FIRST_NAME = "My theme";

/** Light and dark, one set of colors for each. */
export interface ColorSet {
	day: ThemePalette;
	night: ThemePalette;
}

/** The site's own colors, for a member who wears no theme yet. */
export const SITE_COLORS: ColorSet = {
	day: {
		button: "#1a6782",
		card: "#f3f6f8",
		page: "#ffffff",
		text: "#14191e",
	},
	night: {
		button: "#4dd3f0",
		card: "#15181b",
		page: "#05080a",
		text: "#f0f4f7",
	},
};

const SITE_SCENE: ThemeScene = {
	angle: 160,
	day: { from: "#e4f5fb", to: "#b9dcec" },
	kind: "blend",
	night: { from: "#071a23", to: "#12485e" },
};

const plainLook = (pieces: ThemeLook["pieces"]): ThemeLook => ({
	...SITE_COLORS,
	motion: "none",
	pieces,
	scene: SITE_SCENE,
});

/** The pieces a loadout wears, of the kinds a theme dresses. */
function wornPieces(equipped: FlairLoadout): ThemeLook["pieces"] {
	const shown = shownFlair(equipped);
	const pieces: ThemeLook["pieces"] = {};
	for (const kind of THEME_COVERS) {
		const id = shown[kind];
		if (id && isKnownPiece(kind, id)) {
			pieces[kind] = id;
		}
	}
	return pieces;
}

/** The effect whose art was drawn for a shop theme, or none. */
export function motionOfTheme(theme: string): ThemeMotion {
	const slug = flairSlug(theme);
	return (
		THEME_MOTIONS.find((motion) =>
			MOTION_LAYERS[motion].some((layer) => layer.slug === slug)
		) ?? "none"
	);
}

/**
 * A shop theme as a design: its scene, the colors given, and its matching
 * pieces that are in `owned`, for a design holds only the member's own items.
 */
export function lookOfTheme(
	theme: string,
	colors: ColorSet,
	owned: ReadonlySet<string>
): ThemeLook {
	const pieces: ThemeLook["pieces"] = {};
	for (const kind of THEME_COVERS) {
		const id = themePieceId(theme, kind);
		if (id && owned.has(id)) {
			pieces[kind] = id;
		}
	}
	return {
		...colors,
		motion: motionOfTheme(theme),
		pieces,
		scene: { kind: "theme", theme },
	};
}

/**
 * What a new design starts from: the design worn now, or the pieces worn now
 * on a blend of the site's colors. `theme` is set while a shop theme is worn:
 * its colors come from its picture, so the caller builds that look and puts
 * the worn `pieces` on it.
 */
export function startOf(
	equipped: FlairLoadout
): { look: ThemeLook } | { pieces: ThemeLook["pieces"]; theme: string } {
	const own = wornDesign(equipped);
	if (own) {
		return { look: own.look };
	}
	const theme = wornTheme(equipped);
	const pieces = wornPieces(equipped);
	return theme ? { pieces, theme } : { look: plainLook(pieces) };
}

/** True when two looks draw the same, whatever the order of their fields. */
export const sameLook = (a: ThemeLook, b: ThemeLook): boolean =>
	JSON.stringify(cleanLook(a, isKnownPiece)) ===
	JSON.stringify(cleanLook(b, isKnownPiece));

/** What a design shows: its draft while there is one. */
export const lookOf = ({
	draft,
	look,
}: Pick<ThemeDesign, "draft" | "look">): ThemeLook | null => draft ?? look;

/** True while a design has changes that were not saved. */
export const isUnsaved = ({
	draft,
	look,
}: Pick<ThemeDesign, "draft" | "look">): boolean =>
	look === null || (draft !== null && !sameLook(draft, look));

/** "My theme", then "My theme 2": a name none of `names` has. */
export function freeName(
	names: readonly string[],
	base: string = FIRST_NAME
): string {
	const taken = new Set(names);
	for (let n = 1; n <= names.length + 1; n += 1) {
		const end = n === 1 ? "" : ` ${n}`;
		const name = `${base.slice(0, DESIGN_NAME_MAX - end.length).trimEnd()}${end}`;
		if (!taken.has(name)) {
			return name;
		}
	}
	return base;
}

/** The ready-made scenes, the running season's first. */
export function readyScenes(christmas: boolean): ReadyScene[] {
	const festive = ({ id }: ReadyScene) => id.startsWith("xmas");
	return christmas
		? [
				...READY_SCENES.filter(festive),
				...READY_SCENES.filter((scene) => !festive(scene)),
			]
		: [...READY_SCENES];
}

/** The shop themes in `owned`. */
export const ownedThemes = (owned: ReadonlySet<string>): FlairItem[] =>
	THEME_FLAIR.filter(({ id }) => owned.has(id));

/** How a corrected color differs from the one picked. */
export const correctedTo = (
	picked: string,
	shown: string
): "darker" | "lighter" =>
	contrastOf(shown, "#ffffff") > contrastOf(picked, "#ffffff")
		? "darker"
		: "lighter";

interface Size {
	height: number;
	width: number;
}

const clamp = (value: number, min: number, max: number): number =>
	Math.min(max, Math.max(min, value));
/** Two decimals are finer than a pixel, and keep a draft small. */
const rounded = (value: number): number => Math.round(value * 100) / 100;

/** How far a picture that covers `frame` stands out of it, in pixels. */
function overhang(crop: ThemeCrop, frame: Size, picture: Size): Size {
	const cover = Math.max(
		frame.width / picture.width,
		frame.height / picture.height
	);
	return {
		height: picture.height * cover * crop.zoom - frame.height,
		width: picture.width * cover * crop.zoom - frame.width,
	};
}

/** The crop after the picture was dragged `by` pixels inside `frame`. */
export function dragCrop(
	crop: ThemeCrop,
	by: { x: number; y: number },
	frame: Size,
	picture: Size
): ThemeCrop {
	const over = overhang(crop, frame, picture);
	const move = (at: number, pixels: number, room: number) =>
		room > 1 ? rounded(clamp(at - (pixels / room) * 100, 0, 100)) : at;
	return {
		...crop,
		x: move(crop.x, by.x, over.width),
		y: move(crop.y, by.y, over.height),
	};
}

export const zoomCrop = (crop: ThemeCrop, zoom: number): ThemeCrop => ({
	...crop,
	zoom: rounded(clamp(zoom, 1, THEME_ZOOM_MAX)),
});

/** One of `items` by a number from 0 up to 1. */
function pick<T>(items: readonly T[], random: () => number): T | undefined {
	return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

const SURPRISE_ANGLES = [120, 160, 200, 315] as const;
/** How often a surprise dresses one kind. */
const PIECE_CHANCE = 0.6;

/** A random blend in two hues, light by day and dark by night. */
function randomBlend(random: () => number): ThemeScene {
	const hue = Math.floor(random() * 360);
	const second = (hue + 30 + Math.floor(random() * 90)) % 360;
	return {
		angle: pick(SURPRISE_ANGLES, random) ?? 160,
		day: { from: hslHex(hue, 70, 88), to: hslHex(second, 65, 74) },
		kind: "blend",
		night: { from: hslHex(hue, 55, 12), to: hslHex(second, 50, 28) },
	};
}

/** A random scene for "Surprise me": every third one is a blend. */
export function randomScene(random: () => number = Math.random): ThemeScene {
	const ready = random() < 0.66 ? pick(READY_SCENES, random) : undefined;
	return ready ? { id: ready.id, kind: "ready" } : randomBlend(random);
}

/** Random pieces among the items the member owns. */
function randomPieces(
	owned: ReadonlySet<string>,
	random: () => number
): ThemeLook["pieces"] {
	const pieces: ThemeLook["pieces"] = {};
	for (const kind of THEME_COVERS) {
		const mine: FlairItem[] = flairOfKind(kind).filter(({ id }) =>
			owned.has(id)
		);
		const item = random() < PIECE_CHANCE ? pick(mine, random) : undefined;
		if (item) {
			pieces[kind] = item.id;
		}
	}
	return pieces;
}

/** "Surprise me": one of the scene's color sets, an effect and owned pieces. */
export function randomLook(
	scene: ThemeScene,
	sets: readonly ColorSet[],
	owned: ReadonlySet<string>,
	random: () => number = Math.random
): ThemeLook {
	const { day, night } = pick(sets, random) ?? SITE_COLORS;
	return {
		day,
		motion: pick(THEME_MOTIONS, random) ?? "none",
		night,
		pieces: randomPieces(owned, random),
		scene,
	};
}

/** `look` with one piece put on, or that kind left empty. */
export function withPiece(
	look: ThemeLook,
	kind: ThemeCover,
	id: string | null
): ThemeLook {
	const { [kind]: _old, ...rest } = look.pieces;
	return { ...look, pieces: id === null ? rest : { ...rest, [kind]: id } };
}

/** "#rrggbb" of a hue (0 to 360), a saturation and a lightness in percent. */
export function hslHex(hue: number, saturation: number, light: number): string {
	const l = light / 100;
	const reach = (saturation / 100) * Math.min(l, 1 - l);
	const channel = (offset: number) => {
		const k = (offset + (((hue % 360) + 360) % 360) / 30) % 12;
		const value = l - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(value * 255)
			.toString(16)
			.padStart(2, "0");
	};
	return `#${channel(0)}${channel(8)}${channel(4)}`;
}
