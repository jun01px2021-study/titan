/**
 * Fort Fortune art: where every picture lives and how each map's scene is
 * laid out. All of it comes from the TF2 game files (see ART-CREDITS.md):
 * the landmarks are rendered from each map's own models, the skies are the
 * map's skybox, the ground its own ground texture.
 *
 * Each landmark's place (x, y, the foot of its picture), its width on the
 * scene and the shape of its picture live here, with the art they fit; the
 * catalog only names the landmarks. Every landmark has three pictures:
 * built, plan (the blueprint before it is built) and hit (scorched).
 */
import type { FortuneSymbol } from "@hype/contracts/fortune-catalog";

const ROOT = "/arcade/fortune";

/** Width over height of the scene every map is laid out on. */
export const FORTUNE_SCENE_RATIO = 1000 / 760;

/** Share of the scene's height above the horizon. */
export const FORTUNE_HORIZON = 0.24;

export interface FortunePieceArt {
	/** Height over width of the picture. */
	ratio: number;
	/** Width on the scene, percent of the scene's width. */
	w: number;
	/** Where its foot stands, percent of the scene's width and height. */
	x: number;
	y: number;
}

export interface FortuneDecorArt extends FortunePieceArt {
	id: string;
}

export interface FortuneSceneArt {
	/** Decor that is never built (Badwater's cart). */
	decor: readonly FortuneDecorArt[];
	/** The ground's own colour, under its texture. */
	ground: string;
	/** The sky at the horizon. */
	haze: string;
	pieces: Readonly<Record<string, FortunePieceArt>>;
	/** The sky at the top. */
	sky: string;
}

const piece = (
	w: number,
	width: number,
	height: number,
	x: number,
	y: number
): FortunePieceArt => ({
	ratio: height / width,
	w,
	x,
	y,
});

const SCENES: Readonly<Record<string, FortuneSceneArt>> = {
	"2fort": {
		decor: [],
		ground: "#8a7a4a",
		haze: "#aaccda",
		pieces: {
			bridge: piece(25, 960, 572, 50, 33),
			"blu-fort": piece(37, 960, 656, 80, 40),
			"intel-room": piece(27, 960, 603, 70, 75),
			"red-fort": piece(36, 960, 795, 20, 40),
			sewers: piece(34, 960, 644, 30, 74),
		},
		sky: "#6494bb",
	},
	badwater: {
		decor: [{ ...piece(8, 695, 703, 12, 86), id: "cart" }],
		ground: "#a8674a",
		haze: "#d8d0ca",
		pieces: {
			attic: piece(31, 960, 664, 82, 38),
			bunker: piece(30, 960, 705, 32, 74),
			pit: piece(29, 960, 630, 70, 74),
			roof: piece(31, 960, 679, 18, 38),
			silos: piece(28, 960, 806, 50, 34),
		},
		sky: "#8e9cc9",
	},
	dustbowl: {
		decor: [],
		ground: "#a87e54",
		haze: "#dad7c7",
		pieces: {
			"balcony-house": piece(28, 960, 930, 31, 75),
			factory: piece(34, 960, 606, 82, 39),
			"middle-building": piece(21, 698, 957, 69, 75),
			pillbox: piece(30, 960, 808, 18, 39),
			rocket: piece(26, 818, 880, 50, 37),
		},
		sky: "#7cbff1",
	},
	frontier: {
		decor: [],
		ground: "#7b684e",
		haze: "#dad2cc",
		pieces: {
			"blu-station": piece(30, 960, 710, 18, 39),
			"cart-shed": piece(31, 960, 674, 31, 75),
			"grain-mill": piece(28, 881, 960, 69, 75),
			"hill-house": piece(28, 960, 815, 82, 39),
			towers: piece(27, 960, 843, 50, 37),
		},
		sky: "#919fca",
	},
	gorge: {
		decor: [],
		ground: "#91836e",
		haze: "#898ead",
		pieces: {
			gatehouse: piece(33, 960, 586, 18, 39),
			"loading-bay": piece(31, 960, 633, 69, 75),
			"mountain-yard": piece(29, 960, 850, 50, 37),
			"point-b": piece(31, 960, 676, 31, 75),
			silo: piece(27, 960, 857, 82, 39),
		},
		sky: "#9fb6d4",
	},
	granary: {
		decor: [],
		ground: "#c49a52",
		haze: "#e0d9c1",
		pieces: {
			"blu-house": piece(31, 960, 610, 69, 74),
			"blu-hq": piece(31, 869, 603, 83, 38),
			"middle-point": piece(30, 960, 814, 50, 37),
			"red-house": piece(31, 960, 630, 31, 74),
			"red-hq": piece(29, 936, 545, 17, 38),
		},
		sky: "#ccccc1",
	},
	gravelpit: {
		decor: [],
		ground: "#8d7656",
		haze: "#8a8080",
		pieces: {
			"laser-tower": piece(36, 960, 543, 50, 34),
			radar: piece(28, 951, 720, 18, 38),
			"radio-tower": piece(30, 960, 713, 31, 74),
			"red-base": piece(30, 960, 795, 83, 38),
			siding: piece(34, 960, 535, 70, 76),
		},
		sky: "#665f66",
	},
	harvest: {
		decor: [],
		ground: "#a48454",
		haze: "#e7ca97",
		pieces: {
			"blu-farmhouse": piece(32, 960, 561, 82, 39),
			"blu-side-shed": piece(27, 960, 662, 69, 75),
			"center-shed": piece(29, 960, 613, 50, 37),
			"red-farmhouse": piece(32, 960, 616, 18, 39),
			"red-side-shed": piece(27, 960, 661, 31, 75),
		},
		sky: "#c49f6a",
	},
	hightower: {
		decor: [],
		ground: "#99654a",
		haze: "#b8aaa2",
		pieces: {
			"blu-warehouse": piece(27, 960, 889, 82, 39),
			"cliff-shack": piece(25, 880, 960, 31, 75),
			lifts: piece(25, 913, 960, 69, 75),
			"red-warehouse": piece(24, 855, 960, 18, 39),
			tower: piece(22, 793, 960, 50, 38),
		},
		sky: "#696171",
	},
	hoodoo: {
		decor: [],
		ground: "#99654a",
		haze: "#fbd4a9",
		pieces: {
			"blu-warehouse": piece(32, 960, 806, 82, 39),
			"final-depot": piece(31, 960, 772, 69, 75),
			lookout: piece(31, 960, 732, 31, 75),
			"red-house": piece(29, 960, 744, 18, 39),
			"tin-mill": piece(29, 960, 683, 50, 37),
		},
		sky: "#8d9ba0",
	},
	lakeside: {
		decor: [],
		ground: "#bfa679",
		haze: "#dad2cc",
		pieces: {
			"blu-house": piece(30, 960, 790, 82, 39),
			point: piece(29, 960, 901, 31, 75),
			"red-house": piece(30, 960, 790, 18, 39),
			ruins: piece(29, 860, 766, 69, 75),
			temple: piece(29, 960, 813, 50, 37),
		},
		sky: "#919fca",
	},
	thundermountain: {
		decor: [],
		ground: "#43462f",
		haze: "#575c64",
		pieces: {
			barn: piece(31, 960, 805, 31, 75),
			"binksi-logging": piece(33, 960, 659, 69, 75),
			"log-house": piece(30, 891, 670, 18, 39),
			sawmill: piece(30, 960, 852, 82, 40),
			spiral: piece(25, 801, 890, 50, 37),
		},
		sky: "#3a4148",
	},
	upward: {
		decor: [],
		ground: "#75604e",
		haze: "#a8bec8",
		pieces: {
			"b-hut": piece(29, 960, 796, 31, 75),
			house: piece(30, 960, 822, 18, 39),
			pit: piece(31, 960, 775, 69, 76),
			"spiral-bridge": piece(27, 850, 775, 50, 37),
			"tiles-building": piece(29, 950, 960, 82, 40),
		},
		sky: "#5d7f9a",
	},
	viaduct: {
		decor: [],
		ground: "#c5cdcd",
		haze: "#9584a5",
		pieces: {
			"blu-scullery": piece(28, 960, 826, 82, 39),
			"red-scullery": piece(28, 960, 908, 18, 39),
			shack: piece(30, 960, 593, 31, 75),
			"transition-building": piece(31, 960, 584, 69, 75),
			viaduct: piece(32, 960, 694, 50, 37),
		},
		sky: "#b3b0ce",
	},
	well: {
		decor: [],
		ground: "#6f7442",
		haze: "#b99b83",
		pieces: {
			"blu-rocket-room": piece(29, 925, 926, 83, 40),
			"blu-yard": piece(32, 923, 665, 69, 74),
			railway: piece(31, 960, 632, 50, 36),
			"red-rocket-room": piece(29, 926, 927, 17, 40),
			"red-yard": piece(33, 960, 670, 31, 74),
		},
		sky: "#595a89",
	},
};

/** The scene of a map, or null for a map whose art is not drawn yet. */
export const fortuneSceneArt = (mapId: string): FortuneSceneArt | null =>
	SCENES[mapId] ?? null;

export type FortunePieceLook = "built" | "hit" | "plan";

export const fortunePieceSrc = (
	mapId: string,
	id: string,
	look: FortunePieceLook
): string =>
	`${ROOT}/maps/${mapId}/${id}${look === "built" ? "" : `-${look}`}.webp`;

export const fortuneSkySrc = (mapId: string) => `${ROOT}/sky/${mapId}.webp`;
export const fortuneGroundSrc = (mapId: string) =>
	`${ROOT}/ground/${mapId}.webp`;
export const fortuneSymbolSrc = (symbol: FortuneSymbol) =>
	`${ROOT}/symbols/${symbol}.webp`;
export const fortuneFxSrc = (
	name: "embers" | "explosion-8x8" | "puff" | "sapper" | "smoke-8x1" | "toolbox"
) => `${ROOT}/fx/${name}.webp`;
export const FORTUNE_CRATE_SRC = `${ROOT}/crate.webp`;
