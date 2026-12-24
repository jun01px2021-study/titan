// What the designer of nameplates, frames and name styles (#1630) offers: the
// words for every pattern, shape and border, ready colours and the design each
// one starts with. Only the designer page and the server read this file; what a
// profile needs to draw a design is in ./flair-piece.
//
// The records are typed by the lists of ./flair-piece: a new pattern or shape
// does not compile until it has its words here. Moving effects are the own
// theme's (./theme-look and ./theme-effects) and fonts are ./theme-fonts: they
// have no second list.
import type {
	FlairPiece,
	FrameMove,
	FramePiece,
	FrameShape,
	NameMove,
	NamePiece,
	NameplatePiece,
	PlateBorderStyle,
	PlatePattern,
} from "./flair-piece";
import type { PieceKind } from "./flair-piece-id";
import { THEME_EFFECTS } from "./theme-effects";
import { THEME_FONTS } from "./theme-fonts";
import { SITE_FONT } from "./theme-lettering";
import { readableStops } from "./theme-readable";

export const PLATE_PATTERN_NAMES: Readonly<Record<PlatePattern, string>> = {
	checks: "Checks",
	dots: "Dots",
	grid: "Grid",
	none: "None",
	rays: "Rays",
	scales: "Scales",
	stripes: "Stripes",
	waves: "Waves",
	zigzag: "Zigzag",
};

export const PLATE_BORDER_NAMES: Readonly<Record<PlateBorderStyle, string>> = {
	dashed: "Dashed",
	dotted: "Dotted",
	double: "Double",
	solid: "Solid",
};

export const FRAME_SHAPE_NAMES: Readonly<Record<FrameShape, string>> = {
	dashes: "Dashes",
	dots: "Dots",
	double: "Double ring",
	gear: "Gear",
	hexagon: "Hexagon",
	laurel: "Laurel",
	ring: "Ring",
	star: "Star",
};

export const FRAME_MOVE_NAMES: Readonly<Record<FrameMove, string>> = {
	none: "Still",
	pulse: "Pulse",
	shine: "Shine",
	turn: "Turn",
};

export const NAME_MOVE_NAMES: Readonly<Record<NameMove, string>> = {
	none: "Still",
	pulse: "Pulse",
	sweep: "Sweep",
};

/** Ready colours, one tap each. */
export const PIECE_PRESETS: readonly {
	colours: readonly string[];
	name: string;
}[] = [
	{ colours: ["#ffb347", "#ff5e62"], name: "Sunrise" },
	{ colours: ["#4fe3d0", "#3a7bd5"], name: "Coldfront" },
	{ colours: ["#c471ed", "#f64f59"], name: "Dusk" },
	{ colours: ["#ffd700", "#fff3b0", "#c79a00"], name: "Australium" },
	{ colours: ["#b8383b", "#5885a2"], name: "RED and BLU" },
	{ colours: ["#76b852", "#8dc26f"], name: "Mint" },
	{ colours: ["#ff7ac8", "#8ad8ff"], name: "Pyroland" },
	{
		colours: ["#ff4d4d", "#ffd24d", "#4dff88", "#4da6ff", "#b84dff"],
		name: "Rainbow",
	},
	{ colours: ["#8e9eab", "#eef2f3"], name: "Steel" },
];

/** The design each designer starts with. */
export const PIECE_START: {
	readonly frame: FramePiece;
	readonly nameplate: NameplatePiece;
	readonly nameStyle: NamePiece;
} = {
	frame: {
		colours: ["#4fe3d0", "#3a7bd5"],
		glow: 1,
		kind: "frame",
		move: "none",
		picture: null,
		shape: "ring",
		width: 5,
	},
	nameplate: {
		angle: 100,
		border: null,
		colours: ["#ffb347", "#ff5e62"],
		kind: "nameplate",
		motion: "none",
		pattern: "stripes",
		picture: null,
	},
	nameStyle: nameColours(
		{
			font: SITE_FONT,
			glow: 0,
			kind: "nameStyle",
			move: "none",
			outline: null,
			spacing: 0,
			weight: 700,
		},
		["#4fe3d0", "#3a7bd5"]
	),
};

/** A name style in these colours: the player picks one set, it stores two. */
export function nameColours(
	style: Omit<NamePiece, "day" | "night">,
	colours: readonly string[]
): NamePiece {
	return {
		...style,
		day: readableStops(colours, "day"),
		night: readableStops(colours, "night"),
	};
}

/**
 * The design as it may be saved. Only a name has to be read: its colours are
 * corrected for a light and a dark page. The designer shows the same, and the
 * server applies it to what it is sent.
 */
export const finishPiece = (piece: FlairPiece): FlairPiece =>
	piece.kind === "nameStyle"
		? {
				...piece,
				day: readableStops(piece.day, "day"),
				night: readableStops(piece.night, "night"),
			}
		: piece;

/**
 * Whether its font or its effect is one we offer. A page only checks how an id
 * is written (./flair-piece), as it does not load the lists.
 */
export function isOfferedPiece(piece: FlairPiece): boolean {
	if (piece.kind === "nameStyle") {
		const { font } = piece;
		return font === SITE_FONT || THEME_FONTS.some(({ id }) => id === font);
	}
	if (piece.kind === "nameplate" && typeof piece.motion !== "string") {
		const { id: effect } = piece.motion;
		return THEME_EFFECTS.some(({ id }) => id === effect);
	}
	return true;
}

/** How a kind is called in a sentence. */
export const PIECE_WORDS: Readonly<Record<PieceKind, string>> = {
	frame: "avatar frame",
	nameplate: "nameplate",
	nameStyle: "name style",
};
