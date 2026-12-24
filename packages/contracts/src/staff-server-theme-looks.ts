/**
 * Staff console: how a map theme looks, and what an own mix can be made of
 * (titantf/titan#1857).
 *
 * The lists are the ones of the in-game menu `!themes` > Customize
 * (titan-seasonal/themes_look.sp, themes_skies.sp, themes_table.sp);
 * staff-server-theme-looks.test.ts holds them next to each other. Saved mixes
 * are presets: the API keeps them and every game server fetches them
 * (`GET /api/game/v1/themes/presets`).
 */

export const THEME_WEATHERS = [
	{ key: "snow", title: "Snow" },
	{ key: "rain", title: "Rain" },
	{ key: "leaves", title: "Leaves" },
	{ key: "fireflies", title: "Fireflies" },
	{ key: "mist", title: "Mist" },
	{ key: "wind", title: "Wind and dust" },
	{ key: "lightning", title: "Lightning" },
] as const;
export type ThemeWeather = (typeof THEME_WEATHERS)[number]["key"];

/** How much of a weather: the place in the list is the number that is sent. */
export const THEME_AMOUNTS = ["Off", "Light", "Normal", "Heavy"] as const;
const NORMAL = 2;

export interface ServerThemeFog {
	/** `#rrggbb`. */
	color: string;
	/** Percent; 0 = the map's own fog. */
	density: number;
	end: number;
	/** Of the hills behind the map. */
	farColor: string;
	start: number;
}

export interface ServerThemeLook {
	/** Colour files, one of `THEME_COLORS`. */
	colors: string;
	fog: ServerThemeFog;
	/** 1 (very dark) to 9 (very bright); 6 is as the map was made. */
	light: number;
	/** One of `THEME_SKIES`. */
	sky: string;
	/** Of the colours, in percent. */
	strength: number;
	weather: Record<ThemeWeather, number>;
}

/** A mix with a name, kept by the API and used on every server. */
export interface ServerThemePreset {
	look: ServerThemeLook;
	/** Its name in `sm_theme`; it stays when the title changes. */
	name: string;
	title: string;
	updatedAt: string;
}

export interface ServerThemePresetList {
	items: ServerThemePreset[];
}

/** No game server keeps more than this. */
export const THEME_PRESETS_MAX = 64;
export const THEME_PRESET_TITLE_MIN = 2;
export const THEME_PRESET_TITLE_MAX = 24;

/** The map's own sky. */
export const THEME_SKY_MAP = "map";

export const THEME_SKY_GROUPS = [
	{ key: "map", title: "The map" },
	{ key: "day", title: "Day" },
	{ key: "sunset", title: "Sunset" },
	{ key: "night", title: "Night" },
	{ key: "storm", title: "Storm" },
	{ key: "snow", title: "Snow" },
	{ key: "special", title: "Special" },
] as const;
export type ThemeSkyGroup = (typeof THEME_SKY_GROUPS)[number]["key"];

export interface ThemeSky {
	group: ThemeSkyGroup;
	name: string;
	title: string;
}

/** Skies every player has: from the game itself, or from our download. */
export const THEME_SKIES: readonly ThemeSky[] = [
	{ group: "map", name: "map", title: "The map's own sky" },
	{ group: "day", name: "sky_tf2_04", title: "Clear blue" },
	{ group: "day", name: "sky_dustbowl_01", title: "Dustbowl day" },
	{ group: "day", name: "sky_upward", title: "Upward day" },
	{ group: "day", name: "sky_hydro_01", title: "Hydro morning" },
	{ group: "day", name: "sky_trainyard_01", title: "Trainyard sunbeams" },
	{ group: "day", name: "sky_granary_01", title: "Granary haze" },
	{ group: "day", name: "sky_island_01", title: "Island clouds" },
	{ group: "day", name: "sky_day01_01", title: "White clouds" },
	{ group: "day", name: "sky_day01_04", title: "Bright clouds" },
	{ group: "day", name: "sky_day01_05", title: "Sun behind clouds" },
	{ group: "day", name: "sky_day02_01", title: "Soft blue" },
	{ group: "day", name: "sky_day02_02", title: "Pale blue" },
	{ group: "day", name: "sky_day02_03", title: "Light haze" },
	{ group: "day", name: "sky_day02_04", title: "Grey haze" },
	{ group: "sunset", name: "sky_well_01", title: "Well evening" },
	{ group: "sunset", name: "sky_badlands_01", title: "Badlands evening" },
	{ group: "sunset", name: "sky_goldrush_01", title: "Gold Rush evening" },
	{ group: "sunset", name: "sky_gravel_01", title: "Gravel Pit evening" },
	{ group: "sunset", name: "sky_harvest_01", title: "Harvest evening" },
	{ group: "sunset", name: "sky_day01_06", title: "Golden evening" },
	{ group: "sunset", name: "sky_day01_07", title: "Orange sunset" },
	{ group: "sunset", name: "sky_day01_08", title: "Red sunset" },
	{ group: "sunset", name: "sky_day03_06", title: "Last light" },
	{ group: "sunset", name: "sky_day03_06b", title: "Glowing clouds" },
	{ group: "night", name: "sky_night_01", title: "Ghost Town night" },
	{ group: "night", name: "sky_nightfall_01", title: "Double Cross night" },
	{ group: "night", name: "sky_harvest_night_01", title: "Harvest night" },
	{ group: "night", name: "sky_halloween", title: "Halloween" },
	{ group: "night", name: "sky_halloween_night_01", title: "Halloween night" },
	{
		group: "night",
		name: "sky_halloween_night2014_01",
		title: "Halloween night 2014",
	},
	{ group: "night", name: "sky_borealis01", title: "Northern night" },
	{ group: "night", name: "sky_day01_09", title: "Dark blue night" },
	{ group: "night", name: "sky_day02_09", title: "Deep blue evening" },
	{ group: "storm", name: "sky_alpinestorm_01", title: "Alpine storm" },
	{ group: "storm", name: "sky_wasteland02", title: "Rain clouds" },
	{ group: "storm", name: "sky_day02_07", title: "Blue clouds" },
	{ group: "storm", name: "sky_day03_01", title: "Green storm" },
	{ group: "storm", name: "sky_day03_02", title: "Heavy clouds" },
	{ group: "storm", name: "sky_day03_03", title: "Dark clouds" },
	{ group: "storm", name: "sky_day03_04", title: "Broken clouds" },
	{ group: "storm", name: "sky_day03_05", title: "Light after rain" },
	{ group: "snow", name: "sky_morningsnow_01", title: "Snowy morning" },
	{ group: "snow", name: "sky_stormfront_01", title: "Stormfront hills" },
	{ group: "snow", name: "sky_day02_05", title: "Winter white" },
	{ group: "snow", name: "sky_day02_06", title: "Cold grey" },
	{ group: "snow", name: "sky_day02_10", title: "Frosty white" },
	{ group: "special", name: "sky_rainbow_01", title: "Rainbow hills" },
	{ group: "special", name: "sky_titan_pyroland_01", title: "Pyroland" },
	{
		group: "special",
		name: "sky_titan_pyroland_02",
		title: "Pyroland evening",
	},
	{ group: "special", name: "sky_titan_pyroland_03", title: "Pyroland trees" },
	{ group: "special", name: "sky_titan_pyroland_04", title: "Pink Badlands" },
];

export const THEME_LIGHTS = [
	"Very dark",
	"Dark",
	"Dusky",
	"Dim",
	"A little dim",
	"As the map",
	"A little bright",
	"Bright",
	"Very bright",
] as const;

export const THEME_COLORS = [
	{ name: "", title: "None" },
	{ name: "autumn", title: "Autumn" },
	{ name: "dusk", title: "Dusk" },
	{ name: "night", title: "Night" },
	{ name: "storm", title: "Storm" },
	{ name: "summer", title: "Summer" },
	{ name: "winter", title: "Winter" },
	{ name: "storm night", title: "Stormy night" },
	{ name: "winter night", title: "Winter night" },
] as const;
export const THEME_STRENGTHS = [25, 50, 75, 100] as const;

export const THEME_FOG_COLORS = [
	{ hex: "#040508", name: "Black" },
	{ hex: "#0e1422", name: "Night blue" },
	{ hex: "#172733", name: "Ghost Town blue" },
	{ hex: "#353c38", name: "Nightfall green" },
	{ hex: "#3a4048", name: "Storm grey" },
	{ hex: "#6e747a", name: "Grey" },
	{ hex: "#bec6cc", name: "Light grey" },
	{ hex: "#e2e8ee", name: "White" },
	{ hex: "#a8c4e6", name: "Sky blue" },
	{ hex: "#283e78", name: "Deep blue" },
	{ hex: "#603a80", name: "Purple" },
	{ hex: "#d696b4", name: "Pink" },
	{ hex: "#541c1c", name: "Dark red" },
	{ hex: "#be7e42", name: "Orange" },
	{ hex: "#b4966a", name: "Sand" },
	{ hex: "#46683e", name: "Green" },
] as const;
export const THEME_FOG_DISTANCES = [
	{ end: 1500, title: "Very near" },
	{ end: 2500, title: "Near" },
	{ end: 3500, title: "Middle" },
	{ end: 4500, title: "Far" },
	{ end: 6000, title: "Very far" },
] as const;
/** Percent, 0 = off. */
export const THEME_FOG_DENSITIES = [0, 10, 15, 20, 25, 30] as const;
/** Lightning is a glow in the fog, so with it there is at least this much. */
export const THEME_FOG_FLASH = 10;

type FogRow = readonly [
	color: string,
	farColor: string,
	start: number,
	end: number,
	density: number,
];

function look(
	sky: string,
	light: number,
	colors: string,
	weathers: readonly ThemeWeather[],
	[color, farColor, start, end, density]: FogRow
): ServerThemeLook {
	const amount = (key: ThemeWeather) => (weathers.includes(key) ? NORMAL : 0);
	return {
		colors,
		fog: { color, density, end, farColor, start },
		light,
		sky,
		strength: 100,
		weather: {
			fireflies: amount("fireflies"),
			leaves: amount("leaves"),
			lightning: amount("lightning"),
			mist: amount("mist"),
			rain: amount("rain"),
			snow: amount("snow"),
			wind: amount("wind"),
		},
	};
}

/** The map as it was made: what a new mix starts from. */
export const PLAIN_THEME_LOOK: ServerThemeLook = look(
	THEME_SKY_MAP,
	6,
	"",
	[],
	["#6e747a", "#6e747a", 175, 3500, 0]
);

/** How the themes of titan-seasonal/themes_table.sp look, by name. */
export const SERVER_THEME_LOOKS: Readonly<Record<string, ServerThemeLook>> = {
	autumn: look(
		"sky_granary_01",
		6,
		"autumn",
		["leaves"],
		["#be7e42", "#966840", 400, 4500, 0]
	),
	blizzard: look(
		"sky_stormfront_01",
		5,
		"winter",
		["snow"],
		["#ced8e2", "#b4bec8", -100, 1000, 30]
	),
	doublecross: look(
		"sky_nightfall_01",
		1,
		"night",
		[],
		["#101214", "#101214", 600, 5000, 30]
	),
	dusk: look(
		"sky_day03_06",
		3,
		"dusk",
		[],
		["#462c2c", "#341e1e", 300, 4500, 28]
	),
	fireflies: look(
		"sky_night_01",
		2,
		"dusk",
		["fireflies"],
		["#080a0c", "#1e2124", 400, 4500, 25]
	),
	foggy: look(
		"sky_morningsnow_01",
		5,
		"",
		[],
		["#c4ccd2", "#bec6cc", 0, 1800, 30]
	),
	frosty: look(
		"sky_day02_05",
		7,
		"winter",
		[],
		["#a8c4e6", "#aac2de", 200, 3500, 25]
	),
	ghosttown: look(
		"sky_night_01",
		1,
		"night",
		[],
		["#172733", "#282c36", 0, 4500, 30]
	),
	halloweennight: look(
		"sky_halloween_night2014_01",
		2,
		"night",
		["mist"],
		["#3c2414", "#302018", 200, 3500, 28]
	),
	harvestnight: look(
		"sky_harvest_night_01",
		2,
		"dusk",
		["leaves"],
		["#60425e", "#462e46", 100, 5000, 30]
	),
	island: look(
		"sky_island_01",
		7,
		"",
		[],
		["#bec4cc", "#bec4cc", 600, 6000, 0]
	),
	mistynight: look(
		"sky_night_01",
		2,
		"winter night",
		["mist"],
		["#586470", "#38404a", 0, 1600, 30]
	),
	night: look(
		"sky_night_01",
		2,
		"night",
		[],
		["#040508", "#1e2124", 400, 4000, 30]
	),
	nightfall: look(
		"sky_alpinestorm_01",
		2,
		"night",
		[],
		["#353c38", "#434352", 0, 5000, 30]
	),
	pyroland: look(
		"sky_titan_pyroland_01",
		9,
		"summer",
		[],
		["#bee6e6", "#bee6e6", 600, 6000, 0]
	),
	rainbow: look(
		"sky_rainbow_01",
		8,
		"",
		[],
		["#aad2c8", "#aad2c8", 600, 6000, 0]
	),
	rainy: look(
		"sky_wasteland02",
		5,
		"",
		["rain"],
		["#78868c", "#96a2a4", 200, 4000, 25]
	),
	rainynight: look(
		"sky_day01_09",
		2,
		"night",
		["rain"],
		["#0e141a", "#162028", 200, 3500, 30]
	),
	snowynight: look(
		"sky_night_01",
		2,
		"winter night",
		["snow"],
		["#3a445c", "#283042", 200, 3000, 25]
	),
	spooky: look(
		"sky_halloween_night_01",
		2,
		"dusk",
		[],
		["#402258", "#2c183e", 200, 2800, 30]
	),
	spring: look("sky_hydro_01", 7, "", [], ["#c8d2e6", "#c8d2e6", 600, 6000, 0]),
	storm: look(
		"sky_alpinestorm_01",
		4,
		"storm",
		["lightning", "rain"],
		["#1e2124", "#3a4048", 200, 3000, 30]
	),
	stormynight: look(
		"sky_night_01",
		1,
		"storm night",
		["lightning", "rain"],
		["#060709", "#1e2124", 100, 2600, 30]
	),
	summer: look(
		"sky_tf2_04",
		9,
		"summer",
		[],
		["#f0d6a0", "#e2cea4", 600, 6000, 0]
	),
	sunset: look(
		"sky_well_01",
		6,
		"dusk",
		[],
		["#794056", "#411919", 300, 4000, 25]
	),
	sunshower: look(
		"sky_tf2_04",
		9,
		"summer",
		["rain"],
		["#becedc", "#becedc", 600, 6000, 0]
	),
	twilight: look(
		"sky_nightfall_01",
		3,
		"dusk",
		[],
		["#70447a", "#462a50", 300, 3500, 28]
	),
	windy: look(
		"sky_trainyard_01",
		5,
		"",
		["wind"],
		["#b4966a", "#a68c68", 200, 3000, 28]
	),
	winter: look(
		"sky_morningsnow_01",
		5,
		"winter",
		["snow"],
		["#7092be", "#96aac8", 200, 4000, 25]
	),
};

/** The distance to choose from that is closest to where a fog ends. */
export function fogDistanceOf(end: number): number {
	let best: number = THEME_FOG_DISTANCES[0].end;
	for (const choice of THEME_FOG_DISTANCES) {
		if (Math.abs(choice.end - end) < Math.abs(best - end)) {
			best = choice.end;
		}
	}
	return best;
}

export const skyOf = (name: string): ThemeSky | undefined =>
	THEME_SKIES.find((sky) => sky.name === name);
