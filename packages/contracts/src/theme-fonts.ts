// The fonts a member may give a profile theme of their own (#1835). All have an
// open licence (apps/web/public/fonts/theme/LICENSES.txt) and come from the
// site itself; a page loads one only when a design on it uses it. Letters a
// font lacks show in the site's own font.
//
// Not for a page's first load: the designer's Fonts tab and the API read this.

export const THEME_FONT_GROUPS = [
	{ id: "game", name: "Game" },
	{ id: "comic", name: "Comic" },
	{ id: "pixel", name: "Pixel" },
	{ id: "serif", name: "Serif" },
	{ id: "hand", name: "Handwriting" },
	{ id: "future", name: "Futuristic" },
	{ id: "spooky", name: "Spooky" },
	{ id: "clean", name: "Clean" },
] as const;
export type ThemeFontGroup = (typeof THEME_FONT_GROUPS)[number]["id"];

export interface ThemeFontItem {
	group: ThemeFontGroup;
	id: string;
	name: string;
	/** The weights it has, evenly spaced, light to heavy. */
	weights: readonly number[];
}

const ONE = [400] as const;
const TWO = [400, 700] as const;
/** Every hundred from the lightest to the heaviest. */
const range = (from: number, to: number): readonly number[] =>
	Array.from({ length: (to - from) / 100 + 1 }, (_, i) => from + i * 100);

export const THEME_FONTS: readonly ThemeFontItem[] = [
	{ group: "game", id: "bowlby-one", name: "Bowlby One", weights: ONE },
	{ group: "game", id: "alfa-slab-one", name: "Alfa Slab One", weights: ONE },
	{
		group: "game",
		id: "saira-stencil-one",
		name: "Saira Stencil One",
		weights: ONE,
	},
	{ group: "game", id: "black-ops-one", name: "Black Ops One", weights: ONE },
	{ group: "game", id: "russo-one", name: "Russo One", weights: ONE },
	{ group: "game", id: "passion-one", name: "Passion One", weights: TWO },
	{ group: "comic", id: "bangers", name: "Bangers", weights: ONE },
	{ group: "comic", id: "luckiest-guy", name: "Luckiest Guy", weights: ONE },
	{ group: "comic", id: "lilita-one", name: "Lilita One", weights: ONE },
	{ group: "comic", id: "comic-neue", name: "Comic Neue", weights: TWO },
	{
		group: "comic",
		id: "bubblegum-sans",
		name: "Bubblegum Sans",
		weights: ONE,
	},
	{
		group: "pixel",
		id: "press-start-2p",
		name: "Press Start 2P",
		weights: ONE,
	},
	{ group: "pixel", id: "vt323", name: "VT323", weights: ONE },
	{ group: "pixel", id: "silkscreen", name: "Silkscreen", weights: TWO },
	{
		group: "pixel",
		id: "pixelify-sans",
		name: "Pixelify Sans",
		weights: range(400, 700),
	},
	{
		group: "serif",
		id: "playfair-display",
		name: "Playfair Display",
		weights: range(400, 900),
	},
	{ group: "serif", id: "cinzel", name: "Cinzel", weights: range(400, 900) },
	{ group: "serif", id: "lora", name: "Lora", weights: range(400, 700) },
	{
		group: "serif",
		id: "merriweather",
		name: "Merriweather",
		weights: range(300, 900),
	},
	{ group: "serif", id: "abril-fatface", name: "Abril Fatface", weights: ONE },
	{ group: "hand", id: "caveat", name: "Caveat", weights: range(400, 700) },
	{ group: "hand", id: "pacifico", name: "Pacifico", weights: ONE },
	{
		group: "hand",
		id: "permanent-marker",
		name: "Permanent Marker",
		weights: ONE,
	},
	{ group: "hand", id: "kalam", name: "Kalam", weights: TWO },
	{
		group: "future",
		id: "orbitron",
		name: "Orbitron",
		weights: range(400, 900),
	},
	{ group: "future", id: "audiowide", name: "Audiowide", weights: ONE },
	{ group: "future", id: "exo-2", name: "Exo 2", weights: range(100, 900) },
	{ group: "future", id: "oxanium", name: "Oxanium", weights: range(200, 800) },
	{ group: "future", id: "michroma", name: "Michroma", weights: ONE },
	{ group: "spooky", id: "creepster", name: "Creepster", weights: ONE },
	{ group: "spooky", id: "metal-mania", name: "Metal Mania", weights: ONE },
	{
		group: "spooky",
		id: "unifrakturcook",
		name: "UnifrakturCook",
		weights: ONE,
	},
	{ group: "clean", id: "oswald", name: "Oswald", weights: range(200, 700) },
	{
		group: "clean",
		id: "montserrat",
		name: "Montserrat",
		weights: range(100, 900),
	},
	{ group: "clean", id: "nunito", name: "Nunito", weights: range(200, 900) },
	{ group: "clean", id: "rajdhani", name: "Rajdhani", weights: TWO },
];
