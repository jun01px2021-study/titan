// A nameplate, an avatar frame or a name style a player designed (#1630). The
// look is its own id (./flair-piece-id): one short spec that says everything,
// so a loadout, an item and a Workshop design all just carry the id and every
// page can draw it without asking the server.
//
// A spec is a version and a fixed row of fields with "." between them. A list
// inside a field has "_" between its parts, a colour is six hex digits and a
// missing part is "none":
//
//   plate  1.<colours>.<angle>.<pattern>.<border>.<motion>.<picture>
//   frame  1.<shape>.<colours>.<width>.<glow>.<move>.<picture>
//   name   1.<font>.<weight>.<spacing>.<day>.<night>.<outline>.<glow>.<move>
//
// The motion of a plate is one of the first four effects by name, or one of
// ./theme-effects as <id>_<amount>_<direction>_<size>_<speed>, with its colour
// after that when the player picked one.
//
// There is one way to write each design: a spec that would be written in
// another way, or that holds anything unknown, is no known id and is dropped
// like an item that left the catalogue. Never change what a field of version 1
// means; a new field needs a version 2 next to it.
//
// Zod free and small: every page that draws a player reads this file. The
// names of the patterns and shapes and the designer's starting points are in
// ./flair-piece-options.
import { FLAIR_KIND_LABEL, type FlairItem } from "./flair-item";
import {
	PIECE_KINDS,
	type PieceKind,
	pieceId,
	pieceRef,
} from "./flair-piece-id";
import {
	FONT_ID_RE,
	THEME_FONT_LIMITS,
	THEME_FONT_WEIGHTS,
} from "./theme-lettering";
import {
	THEME_MOTIONS,
	THEME_ZOOM_MAX,
	type ThemeCrop,
	type ThemeMotion,
	UPLOAD_ID_RE,
} from "./theme-look";
import {
	isSceneryId,
	THEME_EFFECT_LIMITS,
	type ThemeEffect,
} from "./theme-scenery";
import type { TitleGradientMode } from "./title-gradient";

export const PIECE_COLOURS_MAX = 5;

export const PLATE_PATTERNS = [
	"none",
	"stripes",
	"dots",
	"grid",
	"checks",
	"zigzag",
	"waves",
	"scales",
	"rays",
] as const;
export type PlatePattern = (typeof PLATE_PATTERNS)[number];

export const PLATE_BORDERS = ["solid", "dashed", "dotted", "double"] as const;
export type PlateBorderStyle = (typeof PLATE_BORDERS)[number];

export const FRAME_SHAPES = [
	"ring",
	"double",
	"dashes",
	"dots",
	"hexagon",
	"gear",
	"laurel",
	"star",
] as const;
export type FrameShape = (typeof FRAME_SHAPES)[number];

export const FRAME_MOVES = ["none", "turn", "pulse", "shine"] as const;
export type FrameMove = (typeof FRAME_MOVES)[number];

/** A name moves as a title does (./title-gradient), or stays still. */
export type NameMove = TitleGradientMode | "none";
const NAME_MOVE: Record<NameMove, true> = {
	none: true,
	pulse: true,
	sweep: true,
};
export const NAME_MOVES = Object.keys(NAME_MOVE) as readonly NameMove[];

/** Least and most of every number a designer can set. */
export const PIECE_LIMITS = {
	angle: [0, 359],
	border: [1, 3],
	frameWidth: [2, 10],
	glow: [0, 3],
	outline: [1, 2],
	/** Percent of the avatar's own size. */
	pictureSize: [100, 150],
	spacing: THEME_FONT_LIMITS.head.spacing,
	weight: THEME_FONT_WEIGHTS,
} as const;

/** Smallest picture, in pixels across. */
export const PIECE_PICTURE_MIN_WIDTH = { frame: 256, nameplate: 400 } as const;

/** Colours are "#rrggbb", lower case, as in an own theme. */
export interface NameplatePiece {
	/** Which way the colours blend, in degrees. */
	angle: number;
	border: { colour: string; style: PlateBorderStyle; width: number } | null;
	colours: string[];
	kind: "nameplate";
	/** One of the first four effects by name, or one of ./theme-effects. */
	motion: ThemeEffect | ThemeMotion;
	pattern: PlatePattern;
	/** The player's own upload, over the colours. */
	picture: (ThemeCrop & { upload: string }) | null;
}

export interface FramePiece {
	colours: string[];
	glow: number;
	kind: "frame";
	move: FrameMove;
	/** The player's own transparent picture, in place of the shape. */
	picture: { size: number; upload: string } | null;
	shape: FrameShape;
	width: number;
}

export interface NamePiece {
	/** The colours on a light page, and on a dark one. */
	day: string[];
	/** A font of ./theme-fonts, or SITE_FONT. */
	font: string;
	glow: number;
	kind: "nameStyle";
	move: NameMove;
	night: string[];
	outline: { colour: string; width: number } | null;
	spacing: number;
	weight: number;
}

export type FlairPiece = FramePiece | NamePiece | NameplatePiece;

type Range = readonly [number, number];

const COLOUR_RE = /^[0-9a-f]{6}$/;
const WHOLE_RE = /^-?\d{1,3}$/;
const VERSION = "1";
const NONE = "none";

/** What a field that cannot be read answers; the whole spec is refused. */
const BAD = Symbol("bad");
type Read<T> = T | typeof BAD;

const oneOf = <T extends string>(list: readonly T[], raw: string): Read<T> =>
	list.find((one) => one === raw) ?? BAD;

function whole(raw: string, [min, max]: Range): Read<number> {
	const value = WHOLE_RE.test(raw) ? Number(raw) : Number.NaN;
	return value >= min && value <= max ? value : BAD;
}

const colour = (raw: string): Read<string> =>
	COLOUR_RE.test(raw) ? `#${raw}` : BAD;

function colours(raw: string): Read<string[]> {
	const parts = raw.split("_");
	return parts.length <= PIECE_COLOURS_MAX &&
		parts.every((part) => COLOUR_RE.test(part))
		? parts.map((part) => `#${part}`)
		: BAD;
}

/** The parts of a field with exactly `size` of them, null for "none". */
function group(raw: string, size: number): Read<string[] | null> {
	if (raw === NONE) {
		return null;
	}
	const parts = raw.split("_");
	return parts.length === size ? parts : BAD;
}

const upload = (raw: string): Read<string> =>
	UPLOAD_ID_RE.test(raw) ? raw : BAD;

/** `fields` when each one could be read. `const` keeps BAD its own type. */
function all<const T extends Record<string, unknown>>(
	fields: T
): { [K in keyof T]: Exclude<T[K], typeof BAD> } | null {
	return Object.values(fields).includes(BAD)
		? null
		: (fields as { [K in keyof T]: Exclude<T[K], typeof BAD> });
}

function readBorder(raw: string): Read<NameplatePiece["border"]> {
	const parts = group(raw, 3);
	if (parts === null || parts === BAD) {
		return parts;
	}
	const [style = "", ink = "", width = ""] = parts;
	return (
		all({
			colour: colour(ink),
			style: oneOf(PLATE_BORDERS, style),
			width: whole(width, PIECE_LIMITS.border),
		}) ?? BAD
	);
}

function readMotion(raw: string): Read<NameplatePiece["motion"]> {
	const [id = "", amount, direction = "", size = "", speed = "", ink, ...more] =
		raw.split("_");
	if (amount === undefined) {
		return oneOf(THEME_MOTIONS, id);
	}
	const read = all({
		amount: whole(amount, THEME_EFFECT_LIMITS.amount),
		direction: whole(direction, THEME_EFFECT_LIMITS.direction),
		id: isSceneryId(id) ? id : BAD,
		size: whole(size, THEME_EFFECT_LIMITS.size),
		speed: whole(speed, THEME_EFFECT_LIMITS.speed),
	});
	if (!read || more.length > 0) {
		return BAD;
	}
	if (ink === undefined) {
		return read;
	}
	const color = colour(ink);
	return color === BAD ? BAD : { ...read, color };
}

function readPlatePicture(raw: string): Read<NameplatePiece["picture"]> {
	const parts = group(raw, 4);
	if (parts === null || parts === BAD) {
		return parts;
	}
	const [id = "", x = "", y = "", zoom = ""] = parts;
	const read = all({
		upload: upload(id),
		x: whole(x, [0, 100]),
		y: whole(y, [0, 100]),
		zoom: whole(zoom, [100, THEME_ZOOM_MAX * 100]),
	});
	return read ? { ...read, zoom: read.zoom / 100 } : BAD;
}

function readFramePicture(raw: string): Read<FramePiece["picture"]> {
	const parts = group(raw, 2);
	if (parts === null || parts === BAD) {
		return parts;
	}
	const [id = "", size = ""] = parts;
	return (
		all({
			size: whole(size, PIECE_LIMITS.pictureSize),
			upload: upload(id),
		}) ?? BAD
	);
}

function readOutline(raw: string): Read<NamePiece["outline"]> {
	const parts = group(raw, 2);
	if (parts === null || parts === BAD) {
		return parts;
	}
	const [ink = "", width = ""] = parts;
	return (
		all({
			colour: colour(ink),
			width: whole(width, PIECE_LIMITS.outline),
		}) ?? BAD
	);
}

/** Per kind: how many fields it has and how they are read. */
const READERS: {
	readonly [K in PieceKind]: {
		read: (fields: string[]) => Extract<FlairPiece, { kind: K }> | null;
		size: number;
	};
} = {
	frame: {
		read: ([
			shape = "",
			ink = "",
			width = "",
			glow = "",
			move = "",
			own = "",
		]) =>
			all({
				colours: colours(ink),
				glow: whole(glow, PIECE_LIMITS.glow),
				kind: "frame" as const,
				move: oneOf(FRAME_MOVES, move),
				picture: readFramePicture(own),
				shape: oneOf(FRAME_SHAPES, shape),
				width: whole(width, PIECE_LIMITS.frameWidth),
			}),
		size: 6,
	},
	nameplate: {
		read: ([
			ink = "",
			angle = "",
			pattern = "",
			border = "",
			motion = "",
			own = "",
		]) =>
			all({
				angle: whole(angle, PIECE_LIMITS.angle),
				border: readBorder(border),
				colours: colours(ink),
				kind: "nameplate" as const,
				motion: readMotion(motion),
				pattern: oneOf(PLATE_PATTERNS, pattern),
				picture: readPlatePicture(own),
			}),
		size: 6,
	},
	nameStyle: {
		read: ([
			font = "",
			weight = "",
			spacing = "",
			day = "",
			night = "",
			outline = "",
			glow = "",
			move = "",
		]) =>
			all({
				day: colours(day),
				font: FONT_ID_RE.test(font) ? font : BAD,
				glow: whole(glow, PIECE_LIMITS.glow),
				kind: "nameStyle" as const,
				move: oneOf(NAME_MOVES, move),
				night: colours(night),
				outline: readOutline(outline),
				spacing: whole(spacing, PIECE_LIMITS.spacing),
				weight: whole(weight, PIECE_LIMITS.weight),
			}),
		size: 8,
	},
};

const bare = (list: readonly string[]): string =>
	list.map((one) => one.slice(1)).join("_");
const joined = (parts: readonly (number | string)[] | null): string =>
	parts ? parts.join("_") : NONE;

function motionField(motion: NameplatePiece["motion"]): string {
	if (typeof motion === "string") {
		return motion;
	}
	const { amount, color, direction, id, size, speed } = motion;
	const parts = [id, amount, direction, size, speed];
	return joined(color ? [...parts, color.slice(1)] : parts);
}

function fieldsOf(piece: FlairPiece): (number | string)[] {
	if (piece.kind === "frame") {
		const { glow, move, picture, shape, width } = piece;
		return [
			shape,
			bare(piece.colours),
			width,
			glow,
			move,
			joined(picture && [picture.upload, picture.size]),
		];
	}
	if (piece.kind === "nameplate") {
		const { angle, border, motion, pattern, picture } = piece;
		return [
			bare(piece.colours),
			angle,
			pattern,
			joined(border && [border.style, border.colour.slice(1), border.width]),
			motionField(motion),
			joined(
				picture && [
					picture.upload,
					picture.x,
					picture.y,
					Math.round(picture.zoom * 100),
				]
			),
		];
	}
	const { day, font, glow, move, night, outline, spacing, weight } = piece;
	return [
		font,
		weight,
		spacing,
		bare(day),
		bare(night),
		joined(outline && [outline.colour.slice(1), outline.width]),
		glow,
		move,
	];
}

/** The one way to write a design. */
export const formatPiece = (piece: FlairPiece): string =>
	[VERSION, ...fieldsOf(piece)].join(".");

/** The design a spec says, or null for anything but a spec in its one form. */
export function parsePiece(kind: PieceKind, spec: string): FlairPiece | null {
	const [version, ...fields] = spec.split(".");
	const reader = READERS[kind];
	const piece =
		version === VERSION && fields.length === reader.size
			? reader.read(fields)
			: null;
	return piece && formatPiece(piece) === spec ? piece : null;
}

/** The id a design is worn under: the player's own, or an accepted item's. */
export const idOfPiece = (piece: FlairPiece, made: boolean): string =>
	pieceId({ kind: piece.kind, made, spec: formatPiece(piece) });

/** The design in an id, or null for every other Flair id. */
export function pieceOfId(id: string | null | undefined): FlairPiece | null {
	const ref = pieceRef(id);
	return ref && parsePiece(ref.kind, ref.spec);
}

/** Id of the upload a design shows, if it has a picture. */
export const uploadOfPiece = (piece: FlairPiece | null): string | null =>
	(piece && "picture" in piece && piece.picture?.upload) || null;

const isMoving = (piece: FlairPiece): boolean =>
	piece.kind === "nameplate" ? piece.motion !== "none" : piece.move !== "none";

function itemOf(id: string): FlairItem | undefined {
	const piece = pieceOfId(id);
	if (!piece) {
		return;
	}
	const made = pieceRef(id)?.made === true;
	const label = FLAIR_KIND_LABEL[piece.kind].toLowerCase();
	return {
		animated: isMoving(piece),
		blurb: made ? "Made by a player in the Item Designer." : "Your own design.",
		id,
		kind: piece.kind,
		name: made ? `Workshop ${label}` : `Your own ${label}`,
		piece,
		quality: "Common",
		source: { kind: "workshop", made },
	};
}

/** The designs seen last: a list of players asks for the same few again and again. */
const SEEN_MAX = 300;
const seen = new Map<string, FlairItem>();

/** The Flair item of a designed look, made up from its id. */
export function pieceItem(id: string): FlairItem | undefined {
	const known = seen.get(id);
	if (known) {
		return known;
	}
	const item = itemOf(id);
	if (item) {
		if (seen.size >= SEEN_MAX) {
			seen.clear();
		}
		seen.set(id, item);
	}
	return item;
}

export const isPieceKind = (kind: string): kind is PieceKind =>
	(PIECE_KINDS as readonly string[]).includes(kind);
