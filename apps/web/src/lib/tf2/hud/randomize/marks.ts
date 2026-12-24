// The kill feed, the crosshair and the damage numbers as the randomizer
// builds them (#1660).

import type {
	BuiltinFontId,
	ElementStyle,
	HudLayout,
	SettingValue,
} from "@hype/tf-hud";

import { elementStyle, setToggle } from "@/lib/tf2/hud/layout";
import {
	type Deal,
	GAME,
	pickBuiltin,
	type Step,
	withElement,
	writeWith,
} from "./deal";

type Settings = Record<string, SettingValue>;

/** Your own kills keep the team colours on a light row with dark icons, so a
 * team colour has to read on that row as well as on all the others. */
const LIGHT_FEED: Settings = {
	blue: "#24496e",
	icon: "#4a4640",
	localText: "#33302c",
	red: "#8c2a20",
};
const DARK_FEED: Settings = {
	background: "#000000",
	blue: "#3d78c0",
	icon: "#ffffff",
	localBackground: "#ffffff",
	localText: "#26231f",
	red: "#cf4638",
};

export const rollKillfeed: Step = (layout, deal) => {
	const { dice, palette } = deal;
	const light = dice.chance(palette.moods.includes("soft") ? 0.65 : 0.3);
	const was = elementStyle(layout, GAME, "killfeed");
	const own = was?.settings?.font;
	const size = dice.int(9, 11);
	const { font, layout: next } = writeWith(
		layout,
		"small",
		typeof own === "object" ? own : undefined,
		{ size, weight: 700 }
	);
	const side = was?.settings?.rightAligned;
	return withElement(next, "killfeed", {
		...was,
		settings: {
			...(light
				? {
						...LIGHT_FEED,
						background: palette.paper,
						localBackground: palette.mark,
					}
				: DARK_FEED),
			...(side === undefined ? {} : { rightAligned: side }),
			cornerRadius: dice.pick([0, 0, 3, 4, 6]),
			font,
			iconScale: dice.pick([0.3, 0.35, 0.4]),
			lineHeight: size + dice.int(7, 9),
			lineSpacing: dice.int(2, 4),
			lines: dice.int(4, 6),
		},
	});
};

/**
 * Marks that make a good crosshair, for a font size of 1: how tall the mark
 * itself is, and how far under its label's middle the font draws it.
 */
interface Mark {
	drop: number;
	font: BuiltinFontId;
	glyph: string;
	/** How tall the mark is on the screen, in units: the least and the most. */
	high: number;
	low: number;
	often: number;
	tall: number;
}

const MARKS: readonly Mark[] = [
	{
		drop: -0.005,
		font: "arial",
		glyph: "+",
		high: 16,
		low: 10,
		often: 3,
		tall: 0.42,
	},
	{
		drop: 0.031,
		font: "tf2build",
		glyph: "+",
		high: 14,
		low: 9,
		often: 3,
		tall: 0.35,
	},
	{
		drop: 0.065,
		font: "tahoma",
		glyph: "+",
		high: 15,
		low: 9,
		often: 2,
		tall: 0.48,
	},
	{
		drop: 0.078,
		font: "arial",
		glyph: "x",
		high: 11,
		low: 8,
		often: 2,
		tall: 0.43,
	},
	{
		drop: 0.103,
		font: "verdana",
		glyph: "x",
		high: 11,
		low: 8,
		often: 1,
		tall: 0.44,
	},
	{
		drop: 0.078,
		font: "arial",
		glyph: "o",
		high: 12,
		low: 8,
		often: 2,
		tall: 0.46,
	},
	{
		drop: 0.049,
		font: "couriernew",
		glyph: "o",
		high: 12,
		low: 8,
		often: 1,
		tall: 0.4,
	},
	{
		drop: 0.249,
		font: "arial",
		glyph: ".",
		high: 5,
		low: 3,
		often: 2,
		tall: 0.12,
	},
];
const CROSS_MARKS = MARKS.filter(({ glyph }) => glyph === "x");

/** Half of the 50 by 50 label a mark is drawn in the middle of. */
const HALF_LABEL = 25;

/** A mark right in the middle of the screen, which the font does not do. */
function marked(
	layout: HudLayout,
	mark: Mark,
	units: number,
	weight: number,
	colour: string
): { layout: HudLayout; style: ElementStyle } {
	const { id, layout: next } = pickBuiltin(layout, mark.font);
	const size = Math.round(units / mark.tall);
	const centre = (offset: number) => ({ align: "center" as const, offset });
	return {
		layout: next,
		style: {
			colour,
			font: { font: id, outline: true, size, weight },
			placement: {
				x: centre(-HALF_LABEL),
				y: centre(-HALF_LABEL - Math.round(mark.drop * size)),
			},
			settings: { glyph: mark.glyph },
		},
	};
}

const LIME = "#7dff5c";
const WHITE = "#ffffff";

export const rollCrosshair: Step = (layout, { dice, palette }) => {
	const mark = dice.weighted(MARKS, ({ often }) => often);
	const rolled = marked(
		layout,
		mark,
		dice.int(mark.low, mark.high),
		mark.glyph === "." ? 700 : dice.pick([400, 700]),
		dice.weighted([palette.accent, WHITE, LIME], (colour) =>
			colour === palette.accent ? 3 : 1
		)
	);
	return withElement(rolled.layout, "crosshair", rolled.style);
};

const RED_HIT = "#ff4646";

/** The number of your last hit, right under the crosshair. */
const LAST_HIT = {
	wide: 60,
	x: { align: "center", offset: -30 },
	y: { align: "center", offset: 22 },
} as const;

function withLastHit(layout: HudLayout, { dice, palette }: Deal): HudLayout {
	const was = elementStyle(layout, GAME, "damage");
	const size = dice.int(13, 15);
	const { font, layout: next } = writeWith(
		layout,
		"numbers",
		was?.parts?.lastDamage?.font,
		{ outline: true, size, weight: 700 }
	);
	return withElement(next, "damage", {
		...was,
		parts: {
			lastDamage: {
				colour: palette.hit,
				font,
				placement: { ...LAST_HIT, tall: size + 4 },
			},
		},
	});
}

export const rollDamage: Step = (layout, deal) => {
	const { dice, palette } = deal;
	const was = elementStyle(layout, GAME, "damage");
	const face = (id: string) => {
		const own = was?.settings?.[id];
		return typeof own === "object" ? own : undefined;
	};
	const edge = dice.chance(0.5) ? { outline: true } : { shadow: true };
	const small = dice.int(16, 20);
	const font = writeWith(layout, "numbers", face("font"), {
		...edge,
		size: small,
		weight: 700,
	});
	const big = writeWith(font.layout, "numbers", face("bigFont"), {
		...edge,
		size: small + dice.int(5, 9),
		weight: 700,
	});
	const { parts: _last, ...kept } = was ?? {};
	let next = withElement(big.layout, "damage", {
		...kept,
		settings: {
			bigFont: big.font,
			damage: palette.hit,
			font: font.font,
			heal: palette.heal,
			lifetime: dice.pick([1, 1.5, 2, 2.5]),
		},
	});
	if (dice.chance(0.35)) {
		next = withLastHit(next, deal);
	}
	next = setToggle(next, "hitmarker", dice.chance(0.75));
	if (!next.toggles.hitmarker) {
		return withElement(next, "hitmarker", undefined);
	}
	const hit = marked(
		next,
		dice.pick(CROSS_MARKS),
		dice.int(12, 16),
		dice.pick([400, 700]),
		dice.pick([RED_HIT, palette.hit, WHITE])
	);
	return withElement(hit.layout, "hitmarker", hit.style);
};
