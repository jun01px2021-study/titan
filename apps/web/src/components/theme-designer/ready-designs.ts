// Whole designs to start from (#1835): a scene, colors, fonts, cards and what
// moves. Pieces stay the member's own.
import { freshEffect, THEME_EFFECTS } from "@hype/contracts/theme-effects";
import type { ThemeFont } from "@hype/contracts/theme-lettering";
import type { ThemeLook, ThemeScene } from "@hype/contracts/theme-look";
import type {
	CardStyle,
	ThemeCards,
	ThemeLayout,
	ThemeMoves,
} from "@hype/contracts/theme-parts";
import type { ThemeEffect, ThemeFinish } from "@hype/contracts/theme-scenery";

import { SITE_COLORS } from "./design-model";
import { READY_PALETTES } from "./palettes";
import { cardsIn } from "./parts-model";

export interface ReadyDesign {
	look: ThemeLook;
	name: string;
}

interface Recipe {
	cards: Partial<ThemeCards> & { style: CardStyle };
	/** One of READY_PALETTES. */
	colors: string;
	effects?: ThemeEffect[];
	finish?: ThemeFinish;
	head: ThemeFont;
	layout?: ThemeLayout;
	moves: ThemeMoves;
	name: string;
	scene: ThemeScene;
	text?: ThemeFont;
}

const font = (
	id: string,
	{ size = 100, spacing = 0, weight = 400 }: Partial<ThemeFont> = {}
): ThemeFont => ({ id, size, spacing, weight });

const drawn = (id: string): ThemeScene => ({ id, kind: "drawn" });

/** An effect with some of its amounts changed. */
function effect(id: string, change: Partial<ThemeEffect> = {}): ThemeEffect[] {
	const item = THEME_EFFECTS.find((one) => one.id === id);
	return item ? [{ ...freshEffect(item), ...change }] : [];
}

function made(recipe: Recipe): ReadyDesign {
	const { colors, effects, finish, head, layout, moves, name, scene, text } =
		recipe;
	const { day, night } =
		READY_PALETTES.find((set) => set.name === colors) ?? SITE_COLORS;
	const start = cardsIn(recipe.cards.style, undefined);
	return {
		look: {
			...(start && { cards: { ...start, ...recipe.cards } }),
			day,
			...(effects && { effects }),
			...(finish && { finish }),
			fonts: text ? { head, text } : { head },
			...(layout && { layout }),
			motion: "none",
			moves,
			night,
			pieces: {},
			scene,
		},
		name,
	};
}

const RECIPES: readonly Recipe[] = [
	{
		cards: { style: "glass" },
		colors: "Neon",
		effects: effect("rain", { amount: 40 }),
		head: font("audiowide"),
		layout: { place: "center", shape: "hexagon" },
		moves: {
			button: "glow",
			card: "glow",
			entrance: "focus",
		},
		name: "Neon nights",
		scene: drawn("neon"),
		text: font("exo-2"),
	},
	{
		cards: { style: "paper" },
		colors: "Parchment",
		effects: effect("leaves", { amount: 30 }),
		head: font("cinzel", { weight: 700 }),
		layout: { shape: "shield" },
		moves: { card: "lift", entrance: "unfold" },
		name: "Old map",
		scene: drawn("castle"),
		text: font("lora"),
	},
	{
		cards: { style: "metal" },
		colors: "Steel",
		effects: effect("gears", { amount: 30, speed: 60 }),
		head: font("saira-stencil-one", { spacing: 2 }),
		layout: { banner: "slim", shape: "octagon" },
		moves: {
			button: "press",
			card: "shine",
			entrance: "drop",
		},
		name: "Machine shop",
		scene: drawn("factory"),
		text: font("rajdhani", { size: 108, weight: 700 }),
	},
	{
		cards: { style: "solid" },
		colors: "RED",
		head: font("bowlby-one", { size: 90 }),
		layout: { shape: "rounded" },
		moves: {
			button: "lift",
			card: "lift",
			entrance: "rise",
		},
		name: "RED base",
		scene: { id: "2fort", kind: "ready" },
	},
	{
		cards: { style: "glass" },
		colors: "BLU",
		effects: effect("dust", { amount: 40 }),
		head: font("alfa-slab-one"),
		layout: { place: "right", shape: "rounded" },
		moves: { card: "tilt", entrance: "slide" },
		name: "BLU sky",
		scene: drawn("balloons"),
	},
	{
		cards: { style: "outline" },
		colors: "Australium",
		effects: effect("coins", { amount: 25 }),
		head: font("playfair-display", { weight: 900 }),
		layout: { banner: "tall", shape: "diamond" },
		moves: {
			button: "shine",
			card: "edge",
			entrance: "zoom",
		},
		name: "Australium",
		scene: drawn("mesa"),
	},
	{
		cards: { corners: 28, style: "solid" },
		colors: "Candy",
		effects: effect("bubbles", { amount: 40 }),
		head: font("bubblegum-sans", { size: 115 }),
		layout: { place: "center" },
		moves: {
			button: "grow",
			card: "grow",
			entrance: "zoom",
		},
		name: "Candy land",
		scene: drawn("candy"),
		text: font("nunito", { weight: 600 }),
	},
	{
		cards: { style: "outline" },
		colors: "Blood moon",
		effects: effect("bats", { amount: 40 }),
		head: font("creepster", { size: 120, spacing: 3 }),
		layout: { shape: "shield" },
		moves: { card: "glow", entrance: "swing" },
		name: "Graveyard shift",
		scene: drawn("graveyard"),
	},
	{
		cards: { border: 3, corners: 0, style: "solid" },
		colors: "Unusual",
		effects: effect("rockets", { amount: 25 }),
		head: font("press-start-2p", { size: 80 }),
		layout: { banner: "none", shape: "square" },
		moves: {
			button: "press",
			card: "edge",
			entrance: "drop",
		},
		name: "Arcade",
		scene: drawn("retro"),
		text: font("pixelify-sans"),
	},
	{
		cards: { style: "glass" },
		colors: "Mint",
		effects: effect("flakes", { amount: 40 }),
		head: font("montserrat", { weight: 800 }),
		moves: { card: "lift", entrance: "fade" },
		name: "Northern lights",
		scene: drawn("aurora"),
		text: font("montserrat"),
	},
	{
		cards: { corners: 20, style: "solid" },
		colors: "Rose",
		effects: effect("petals", { amount: 40 }),
		head: font("pacifico"),
		layout: { place: "center", shape: "rounded" },
		moves: {
			button: "grow",
			card: "lift",
			entrance: "rise",
		},
		name: "Blossom",
		scene: drawn("blossom"),
		text: font("nunito"),
	},
	{
		cards: { page: 80, style: "outline" },
		colors: "Ink",
		finish: {
			pattern: { amount: 20, color: "#808080", id: "grid", size: 100 },
		},
		head: font("oswald", { spacing: 4, weight: 600 }),
		layout: { banner: "slim", shape: "square" },
		moves: { button: "press", entrance: "fade" },
		name: "Blueprint",
		scene: {
			angle: 160,
			day: { from: "#fafafa", to: "#dcdcdc" },
			kind: "blend",
			night: { from: "#050505", to: "#262626" },
		},
	},
];

export const READY_DESIGNS: readonly ReadyDesign[] = RECIPES.map(made);
