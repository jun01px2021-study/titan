// The drawn scenes and the patterns of the theme designer (#1835), by name.
// Four layers each, for day and night, in apps/web/public/themes/scenes. Only
// the designer and the API read this list: a page draws a scene by its id.
import { READY_SCENES } from "./theme-look";

export const THEME_SCENE_GROUPS = [
	{ id: "nature", name: "Nature" },
	{ id: "water", name: "Water" },
	{ id: "town", name: "Towns" },
	{ id: "work", name: "Industry" },
	{ id: "space", name: "Space" },
	{ id: "fantasy", name: "Fantasy" },
	{ id: "spooky", name: "Spooky" },
	{ id: "menu", name: "TF2" },
] as const;
export type ThemeSceneGroup = (typeof THEME_SCENE_GROUPS)[number]["id"];

export interface DrawnScene {
	/** The menu pictures of the game are the last group (READY_SCENES). */
	group: Exclude<ThemeSceneGroup, "menu">;
	id: string;
	name: string;
}

export const DRAWN_SCENES: readonly DrawnScene[] = [
	{ group: "nature", id: "alps", name: "Mountains" },
	{ group: "nature", id: "pines", name: "Pine forest" },
	{ group: "nature", id: "autumn", name: "Autumn" },
	{ group: "nature", id: "blossom", name: "Cherry blossom" },
	{ group: "nature", id: "winter", name: "Snowy village" },
	{ group: "nature", id: "aurora", name: "Northern lights" },
	{ group: "nature", id: "mesa", name: "Badlands" },
	{ group: "nature", id: "dunes", name: "Pyramids" },
	{ group: "nature", id: "jungle", name: "Jungle" },
	{ group: "nature", id: "volcano", name: "Volcano" },
	{ group: "water", id: "sea", name: "Sunset sea" },
	{ group: "water", id: "island", name: "Palm beach" },
	{ group: "water", id: "harbor", name: "Harbor" },
	{ group: "water", id: "reef", name: "Coral reef" },
	{ group: "town", id: "city", name: "City" },
	{ group: "town", id: "neon", name: "Neon city" },
	{ group: "town", id: "village", name: "Windmills" },
	{ group: "town", id: "farm", name: "Farm" },
	{ group: "town", id: "balloons", name: "Hot air balloons" },
	{ group: "work", id: "factory", name: "Factory" },
	{ group: "work", id: "quarry", name: "Quarry" },
	{ group: "work", id: "oilfield", name: "Oil field" },
	{ group: "work", id: "railway", name: "Railway" },
	{ group: "space", id: "space", name: "Planets" },
	{ group: "space", id: "moonbase", name: "Moon base" },
	{ group: "space", id: "launch", name: "Rocket launch" },
	{ group: "space", id: "retro", name: "Retro sunset" },
	{ group: "fantasy", id: "castle", name: "Castle" },
	{ group: "fantasy", id: "islands", name: "Floating islands" },
	{ group: "fantasy", id: "mushrooms", name: "Mushroom wood" },
	{ group: "fantasy", id: "cave", name: "Crystal cave" },
	{ group: "fantasy", id: "candy", name: "Candy land" },
	{ group: "spooky", id: "graveyard", name: "Graveyard" },
	{ group: "spooky", id: "pumpkins", name: "Pumpkin field" },
	{ group: "spooky", id: "swamp", name: "Swamp" },
];

/** Every ready-made scene there is, drawn or from the game's menu. */
export const READY_SCENE_COUNT = DRAWN_SCENES.length + READY_SCENES.length;

export interface PatternItem {
	id: string;
	name: string;
}

export const THEME_PATTERNS: readonly PatternItem[] = [
	{ id: "dots", name: "Dots" },
	{ id: "grid", name: "Grid" },
	{ id: "stripes", name: "Stripes" },
	{ id: "lines", name: "Lines" },
	{ id: "checks", name: "Checks" },
	{ id: "waves", name: "Waves" },
	{ id: "zigzag", name: "Zigzag" },
	{ id: "diamonds", name: "Diamonds" },
	{ id: "triangles", name: "Triangles" },
	{ id: "hexagons", name: "Hexagons" },
	{ id: "scales", name: "Scales" },
	{ id: "bricks", name: "Bricks" },
	{ id: "stars", name: "Stars" },
	{ id: "crosses", name: "Crosses" },
	{ id: "hearts", name: "Hearts" },
	{ id: "circuit", name: "Circuit" },
];
