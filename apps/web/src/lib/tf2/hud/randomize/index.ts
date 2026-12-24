// The Randomize button of the HUD builder (#1660): deals a HUD, or some parts
// of it, out of what the builder itself offers. Everything rolled can be read
// and has room on every screen ratio, and what the maker locked, uploaded or
// named stays as it is.

import { type HudLayout, hudLayoutSchema } from "@hype/tf-hud";
import type { HudDefaults } from "@hype/tf-hud/server";

import type { Dice } from "@/lib/randomize/dice";

import { emptyLayout } from "@/lib/tf2/hud/layout";
import type { Deal, HudPart, Step } from "./deal";
import { rollCrosshair, rollDamage, rollKillfeed } from "./marks";
import type { Mood } from "./palettes";
import { ARRANGEMENTS, arrange, PLACED } from "./positions";
import { type Clashes, clashesOf, worse } from "./room";
import { currentPalette, dealPalette, rollColours, rollFonts } from "./theme";
import { rollAmmo, rollHealth, rollMeters } from "./vitals";

export { HUD_PARTS, type HudPart } from "./deal";
export { MOODS, type Mood } from "./palettes";

/** Colours and fonts first: the other parts are painted and written in them. */
const STEPS: readonly (readonly [HudPart, Step])[] = [
	["colours", rollColours],
	["fonts", rollFonts],
	["health", rollHealth],
	["ammo", rollAmmo],
	["meters", rollMeters],
	["killfeed", rollKillfeed],
	["crosshair", rollCrosshair],
	["damage", rollDamage],
];

export interface RolledHud {
	layout: HudLayout;
	/** The colours it was dealt. */
	palette: string;
	/** Where the numbers went, when they were placed. */
	place: string | undefined;
}

interface Attempt extends RolledHud {
	clash: number;
}

export interface HudRoll {
	defaults: HudDefaults;
	dice: Dice;
	/** The parts the maker locked. */
	keep: Iterable<HudPart>;
	layout: HudLayout;
	mood: Mood;
	parts: Iterable<HudPart>;
}

/** Most deals fit at once; a HUD already full of moved parts takes some more. */
const TRIES = 30;

/** Freshly placed parts may touch nothing at all; the others no more than
 * they did, or than TF2's own do. */
const ofOthers = (clashes: Clashes): Clashes =>
	new Map(
		[...clashes].filter(([key]) => !key.split(" ").some((id) => PLACED.has(id)))
	);

function attempt(
	layout: HudLayout,
	deal: Deal,
	allowed: readonly Clashes[]
): Attempt | undefined {
	let next = layout;
	for (const [part, step] of STEPS) {
		if (deal.parts.has(part)) {
			next = step(next, deal);
		}
	}
	const placed = deal.parts.has("positions");
	const spot = deal.dice.weighted(ARRANGEMENTS, ({ often }) => often);
	if (placed) {
		next = arrange(next, deal, spot.deal(deal.dice));
	}
	if (
		!hudLayoutSchema.safeParse(next).success ||
		JSON.stringify(next) === JSON.stringify(layout)
	) {
		return;
	}
	return {
		clash: worse(
			clashesOf(next, deal.defaults),
			placed ? allowed.map(ofOthers) : allowed
		),
		layout: next,
		palette: deal.palette.name,
		place: placed ? spot.name : undefined,
	};
}

/** Rolls the parts that are not locked; null when nothing would change. */
export function rollHud({
	defaults,
	dice,
	keep,
	layout,
	mood,
	parts,
}: HudRoll): RolledHud | null {
	const kept = new Set(keep);
	const rolled = new Set([...parts].filter((part) => !kept.has(part)));
	const allowed = [
		clashesOf(emptyLayout(), defaults),
		clashesOf(layout, defaults),
	];
	let best: Attempt | undefined;
	for (let tries = 0; tries < TRIES && best?.clash !== 0; tries += 1) {
		const found = attempt(
			layout,
			{
				defaults,
				dice,
				keep: kept,
				palette: rolled.has("colours")
					? dealPalette(layout, dice, mood)
					: currentPalette(layout, dice, mood),
				parts: rolled,
			},
			allowed
		);
		if (found && (!best || found.clash < best.clash)) {
			best = found;
		}
	}
	return best
		? { layout: best.layout, palette: best.palette, place: best.place }
		: null;
}
