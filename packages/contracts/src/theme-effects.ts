// The moving effects of the theme designer (#1835), by name, with what each
// one starts at. Only the designer and the API read this list: a page draws an
// effect by its id (packages/site, components/flair/scene-effects).
import type { ThemeEffect } from "./theme-scenery";

export const THEME_EFFECT_GROUPS = [
	{ id: "weather", name: "Weather" },
	{ id: "light", name: "Fire and light" },
	{ id: "party", name: "Party" },
	{ id: "game", name: "TF2" },
	{ id: "spooky", name: "Spooky" },
] as const;
export type ThemeEffectGroup = (typeof THEME_EFFECT_GROUPS)[number]["id"];

export interface EffectItem {
	/** Where it goes first, in degrees. Left out: it has no direction. */
	direction?: number;
	group: ThemeEffectGroup;
	id: string;
	name: string;
}

export const THEME_EFFECTS: readonly EffectItem[] = [
	{ direction: 190, group: "weather", id: "rain", name: "Rain" },
	{ direction: 200, group: "weather", id: "storm", name: "Storm" },
	{ group: "weather", id: "lightning", name: "Lightning" },
	{ direction: 180, group: "weather", id: "flakes", name: "Snowflakes" },
	{ direction: 170, group: "weather", id: "leaves", name: "Leaves" },
	{ direction: 165, group: "weather", id: "petals", name: "Petals" },
	{ direction: 180, group: "weather", id: "feathers", name: "Feathers" },
	{ direction: 60, group: "weather", id: "butterflies", name: "Butterflies" },
	{ direction: 0, group: "light", id: "embers", name: "Embers" },
	{ group: "light", id: "sparkles", name: "Sparkles" },
	{ group: "light", id: "fireflies", name: "Fireflies" },
	{ direction: 45, group: "light", id: "dust", name: "Dust" },
	{ group: "light", id: "fireworks", name: "Fireworks" },
	{ direction: 235, group: "light", id: "meteors", name: "Shooting stars" },
	{ direction: 180, group: "party", id: "confetti", name: "Confetti" },
	{ direction: 0, group: "party", id: "balloons", name: "Balloons" },
	{ direction: 0, group: "party", id: "bubbles", name: "Bubbles" },
	{ direction: 0, group: "party", id: "hearts", name: "Hearts" },
	{ direction: 20, group: "party", id: "notes", name: "Music notes" },
	{ direction: 180, group: "game", id: "money", name: "Money" },
	{ direction: 180, group: "game", id: "coins", name: "Coins" },
	{ group: "game", id: "gears", name: "Gears" },
	{ direction: 60, group: "game", id: "rockets", name: "Rockets" },
	{ direction: 0, group: "game", id: "crits", name: "Crits" },
	{ direction: 180, group: "game", id: "hats", name: "Hats" },
	{ direction: 20, group: "spooky", id: "ghosts", name: "Ghosts" },
	{ direction: 70, group: "spooky", id: "bats", name: "Bats" },
	{ direction: 180, group: "spooky", id: "pumpkins", name: "Pumpkins" },
	{ direction: 180, group: "spooky", id: "skulls", name: "Skulls" },
];

/** An effect as it is when it was just picked. */
export const freshEffect = ({
	direction = 0,
	id,
}: EffectItem): ThemeEffect => ({
	amount: 50,
	direction,
	id,
	size: 100,
	speed: 100,
});
