// A member's own profile theme (#1783): what one design holds. It goes in the
// theme slot like a shop theme (./flair-themes) under one id, OWN_THEME_ID.
// What a shop theme keeps in code and art files (its scene and colours) a
// design carries as data, with a piece for every kind in THEME_COVERS.
//
// Zod free: every page that draws a player reads this file. The request and
// response schemas are in ./theme-designs, the colour rules in
// ./theme-readable.
import type { FlairKind } from "./flair-item";
import { THEME_COVERS, THEME_FLAIR, type ThemeCover } from "./flair-themes";
import { cleanFonts, type ThemeFonts } from "./theme-lettering";
import {
	cleanCards,
	cleanLayout,
	cleanMoves,
	type ThemeCards,
	type ThemeLayout,
	type ThemeMoves,
} from "./theme-parts";
import {
	cleanEffects,
	cleanFinish,
	isSceneryId,
	type ThemeEffect,
	type ThemeFinish,
} from "./theme-scenery";

/** The id in the theme slot while a design of the player's own is worn. */
export const OWN_THEME_ID = "theme-own";

/** A colour as the designs store it: "#rrggbb", lower case. */
const HEX_RE = /^#[0-9a-f]{6}$/;
export const UPLOAD_ID_RE = /^[0-9a-f]{32}$/;
/** The address of one of our own still uploads, and nothing else. */
const PICTURE_URL_RE =
	/^https?:\/\/[\w.:-]+\/(?:[\w-]+\/)*uploads\/([0-9a-f]{32})\.webp$/;

export const THEME_PALETTE_KEYS = ["page", "card", "button", "text"] as const;
export type ThemePaletteKey = (typeof THEME_PALETTE_KEYS)[number];
/** Colours a design may set on top (#1835); left out, they follow the four. */
export const THEME_EXTRA_KEYS = [
	"heading",
	"quiet",
	"link",
	"bar",
	"border",
] as const;
export type ThemeExtraKey = (typeof THEME_EXTRA_KEYS)[number];
export const THEME_COLOUR_KEYS = [
	...THEME_PALETTE_KEYS,
	...THEME_EXTRA_KEYS,
] as const;
export type ThemeColourKey = (typeof THEME_COLOUR_KEYS)[number];
export type ThemePalette = Record<ThemePaletteKey, string> &
	Partial<Record<ThemeExtraKey, string>>;

/** What moves over the scene. */
export const THEME_MOTIONS = [
	"none",
	"snow",
	"sparks",
	"fog",
	"stars",
] as const;
export type ThemeMotion = (typeof THEME_MOTIONS)[number];

export interface ReadyScene {
	id: string;
	name: string;
	/** Width in pixels of the largest file every scene has. */
	width: 1820 | 1920;
}

/** Ready-made scenes every member may use: the game's own menu pictures. */
export const READY_SCENES: readonly ReadyScene[] = [
	{ id: "2fort", name: "2Fort", width: 1920 },
	{ id: "gravelpit", name: "Gravel Pit", width: 1920 },
	{ id: "upward", name: "Upward", width: 1920 },
	{ id: "mvm", name: "Mann vs. Machine", width: 1920 },
	{ id: "classic01", name: "Classic", width: 1820 },
	{ id: "classic02", name: "Classic II", width: 1820 },
	{ id: "summer2023", name: "Summer", width: 1820 },
	{ id: "xmas2011", name: "Smissmas 2011", width: 1820 },
	{ id: "xmas2020", name: "Smissmas 2020", width: 1820 },
	{ id: "xmas2023", name: "Smissmas 2023", width: 1920 },
];

/** The picture of a ready-made scene, from the site's own address. */
export const readyScenePath = (
	{ id, width }: ReadyScene,
	size: "phone" | "wide" = "wide"
): string => `/servers/menu/${id}-${size === "phone" ? 1280 : width}.webp`;

export interface ThemeBlend {
	from: string;
	/** Colours on the way (#1835), left out for a blend of two. */
	mid?: string[];
	to: string;
}
export const THEME_BLEND_MID_MAX = 3;

/** Which part of a picture shows: the point kept in view, and how close. */
export interface ThemeCrop {
	/** Percent from the left and from the top. */
	x: number;
	y: number;
	/** 1 fills the screen, up to THEME_ZOOM_MAX. */
	zoom: number;
}
export const THEME_ZOOM_MAX = 4;

/** Smallest picture for a scene, in pixels across. */
export const THEME_PICTURE_MIN_WIDTH = 800;

export type ThemeScene =
	| { angle: number; day: ThemeBlend; kind: "blend"; night: ThemeBlend }
	| {
			desktop: ThemeCrop;
			kind: "picture";
			phone: ThemeCrop;
			/** Id of the player's own upload (/api/media/uploads). */
			upload: string;
			/** Its public address, written by the server. */
			url: string;
	  }
	| { id: string; kind: "ready" }
	/** A scene in layers, for day and night (./theme-scenes). */
	| { id: string; kind: "drawn" }
	/** The scene of a shop theme the player owns. */
	| { kind: "theme"; theme: string };

export interface ThemeLook {
	/** Left out while the cards are plain (./theme-parts). */
	cards?: ThemeCards;
	day: ThemePalette;
	/** What moves over the scene besides `motion`; left out for nothing. */
	effects?: ThemeEffect[];
	/** Changes to the scene's picture; left out for none (./theme-scenery). */
	finish?: ThemeFinish;
	/** Left out while the site's own fonts are used (./theme-lettering). */
	fonts?: ThemeFonts;
	/** The top of the profile, where it differs from every other. */
	layout?: ThemeLayout;
	motion: ThemeMotion;
	/** How the page comes in and answers the pointer. */
	moves?: ThemeMoves;
	night: ThemePalette;
	/** Pieces the player owns; a kind left out shows nothing. */
	pieces: Partial<Record<ThemeCover, string>>;
	scene: ThemeScene;
}

/** The design in the theme slot: `Profile.flair.own`. */
export interface OwnTheme {
	/** The design's id, which a report names. */
	id: string;
	look: ThemeLook;
}

/** Whether `id` is a piece that exists for `kind` (./flair-catalog). */
export type KnownPiece = (kind: FlairKind, id: string) => boolean;

type Raw = Record<string, unknown>;

const record = (raw: unknown): Raw | undefined =>
	raw !== null && typeof raw === "object" ? (raw as Raw) : undefined;

const isHex = (raw: unknown): raw is string =>
	typeof raw === "string" && HEX_RE.test(raw);

const within = (raw: unknown, min: number, max: number): raw is number =>
	typeof raw === "number" && raw >= min && raw <= max;

function cleanPalette(raw: unknown): ThemePalette | undefined {
	const { button, card, page, text } = record(raw) ?? {};
	if (!(isHex(button) && isHex(card) && isHex(page) && isHex(text))) {
		return;
	}
	const palette: ThemePalette = { button, card, page, text };
	for (const key of THEME_EXTRA_KEYS) {
		const colour = record(raw)?.[key];
		if (isHex(colour)) {
			palette[key] = colour;
		}
	}
	return palette;
}

function cleanBlend(raw: unknown): ThemeBlend | undefined {
	const { from, mid, to } = record(raw) ?? {};
	if (!(isHex(from) && isHex(to))) {
		return;
	}
	const colours = Array.isArray(mid)
		? mid.filter(isHex).slice(0, THEME_BLEND_MID_MAX)
		: [];
	return colours.length > 0 ? { from, mid: colours, to } : { from, to };
}

function cleanCrop(raw: unknown): ThemeCrop | undefined {
	const { x, y, zoom } = record(raw) ?? {};
	return within(x, 0, 100) &&
		within(y, 0, 100) &&
		within(zoom, 1, THEME_ZOOM_MAX)
		? { x, y, zoom }
		: undefined;
}

function cleanPicture(raw: Raw): ThemeScene | undefined {
	const { upload, url } = raw;
	const desktop = cleanCrop(raw.desktop);
	const phone = cleanCrop(raw.phone);
	if (
		!(desktop && phone) ||
		typeof upload !== "string" ||
		typeof url !== "string" ||
		!UPLOAD_ID_RE.test(upload) ||
		PICTURE_URL_RE.exec(url)?.[1] !== upload
	) {
		return;
	}
	return { desktop, kind: "picture", phone, upload, url };
}

function cleanScene(raw: unknown): ThemeScene | undefined {
	const scene = record(raw);
	if (scene?.kind === "blend") {
		const day = cleanBlend(scene.day);
		const night = cleanBlend(scene.night);
		return day && night && within(scene.angle, 0, 360)
			? { angle: scene.angle, day, kind: "blend", night }
			: undefined;
	}
	if (scene?.kind === "picture") {
		return cleanPicture(scene);
	}
	if (scene?.kind === "ready") {
		const ready = READY_SCENES.find(({ id }) => id === scene.id);
		return ready && { id: ready.id, kind: "ready" };
	}
	if (scene?.kind === "drawn") {
		return isSceneryId(scene.id) ? { id: scene.id, kind: "drawn" } : undefined;
	}
	if (scene?.kind === "theme") {
		const theme = THEME_FLAIR.find(({ id }) => id === scene.theme);
		return theme && { kind: "theme", theme: theme.id };
	}
}

/**
 * A stored look cleaned to what the clients can draw. A piece that left the
 * catalogue is dropped; a look without a whole scene or whole colours is
 * undefined.
 */
export function cleanLook(
	raw: unknown,
	known: KnownPiece
): ThemeLook | undefined {
	const look = record(raw);
	const day = cleanPalette(look?.day);
	const night = cleanPalette(look?.night);
	const scene = cleanScene(look?.scene);
	if (!(day && night && scene)) {
		return;
	}
	const sent = record(look?.pieces) ?? {};
	const pieces: ThemeLook["pieces"] = {};
	for (const kind of THEME_COVERS) {
		const id = sent[kind];
		if (typeof id === "string" && known(kind, id)) {
			pieces[kind] = id;
		}
	}
	const cards = cleanCards(look?.cards);
	const effects = cleanEffects(look?.effects);
	const finish = cleanFinish(look?.finish);
	const fonts = cleanFonts(look?.fonts);
	const layout = cleanLayout(look?.layout);
	const moves = cleanMoves(look?.moves);
	return {
		...(cards && { cards }),
		day,
		...(effects && { effects }),
		...(finish && { finish }),
		...(fonts && { fonts }),
		...(layout && { layout }),
		motion: THEME_MOTIONS.find((motion) => motion === look?.motion) ?? "none",
		...(moves && { moves }),
		night,
		pieces,
		scene,
	};
}

/** The worn design (`Profile.flair.own`) cleaned, or undefined. */
export function cleanOwnTheme(
	raw: unknown,
	known: KnownPiece
): OwnTheme | undefined {
	const { id, look: rawLook } = record(raw) ?? {};
	const look = cleanLook(rawLook, known);
	return typeof id === "string" && id !== "" && look ? { id, look } : undefined;
}

/**
 * The scene a design falls back to when its picture was removed or its theme
 * was sold: a blend of its own page and card colours.
 */
export const plainScene = ({
	day,
	night,
}: Pick<ThemeLook, "day" | "night">): ThemeScene => ({
	angle: 160,
	day: { from: day.page, to: day.card },
	kind: "blend",
	night: { from: night.page, to: night.card },
});
