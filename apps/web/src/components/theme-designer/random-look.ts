// "Surprise me" in the theme designer (#1783): a random scene, colors, effect
// and pieces. Loaded with the first press.
import { type FlairItem, flairOfKind } from "@hype/contracts/flair-catalog";
import { THEME_COVERS } from "@hype/contracts/flair-themes";
import { freshEffect, THEME_EFFECTS } from "@hype/contracts/theme-effects";
import {
	READY_SCENES,
	THEME_MOTIONS,
	type ThemeLook,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import { THEME_MOVES } from "@hype/contracts/theme-parts";
import { DRAWN_SCENES } from "@hype/contracts/theme-scenes";

import { type ColorSet, hslHex, SITE_COLORS } from "./design-model";
import { CARD_LOOKS, withCards, withMove } from "./parts-model";

/** One of `items` by a number from 0 up to 1. */
function pick<T>(items: readonly T[], random: () => number): T | undefined {
	return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

const ANGLES = [120, 160, 200, 315] as const;
/** How often a surprise dresses one kind. */
const PIECE_CHANCE = 0.6;
const EFFECT_CHANCE = 0.5;
const CARDS_CHANCE = 0.6;
const ENTRANCE_CHANCE = 0.5;

const SCENES: readonly ThemeScene[] = [
	...DRAWN_SCENES.map(({ id }) => ({ id, kind: "drawn" as const })),
	...READY_SCENES.map(({ id }) => ({ id, kind: "ready" as const })),
];

/** A random blend in two hues, light by day and dark by night. */
function randomBlend(random: () => number): ThemeScene {
	const hue = Math.floor(random() * 360);
	const second = (hue + 30 + Math.floor(random() * 90)) % 360;
	return {
		angle: pick(ANGLES, random) ?? 160,
		day: { from: hslHex(hue, 70, 88), to: hslHex(second, 65, 74) },
		kind: "blend",
		night: { from: hslHex(hue, 55, 12), to: hslHex(second, 50, 28) },
	};
}

/** A random scene: every fifth one is a blend. */
export function randomScene(random: () => number = Math.random): ThemeScene {
	const ready = random() < 0.8 ? pick(SCENES, random) : undefined;
	return ready ?? randomBlend(random);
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

/** One of the scene's color sets, cards, moving parts and owned pieces. */
export function randomLook(
	scene: ThemeScene,
	sets: readonly ColorSet[],
	owned: ReadonlySet<string>,
	random: () => number = Math.random
): ThemeLook {
	const { day, night } = pick(sets, random) ?? SITE_COLORS;
	const effect =
		random() < EFFECT_CHANCE ? pick(THEME_EFFECTS, random) : undefined;
	const cards =
		random() < CARDS_CHANCE ? pick(CARD_LOOKS, random)?.start : undefined;
	const entrance =
		random() < ENTRANCE_CHANCE ? pick(THEME_MOVES.entrance, random) : undefined;
	const look: ThemeLook = {
		day,
		...(effect && { effects: [freshEffect(effect)] }),
		// One thing at a time moves over a surprise.
		motion: effect ? "none" : (pick(THEME_MOTIONS, random) ?? "none"),
		night,
		pieces: randomPieces(owned, random),
		scene,
	};
	return withMove(withCards(look, cards), "entrance", entrance);
}
