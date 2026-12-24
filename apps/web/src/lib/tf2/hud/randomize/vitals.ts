// Your health, your ammo and the class meters as the randomizer builds them
// (#1660): big numbers on TF2's plates, darkened to read, or straight over
// the game with an edge around them.

import type { FontStyle, HudLayout, PanelStyle } from "@hype/tf-hud";

import {
	elementStyle,
	setColour,
	setFontStyle,
	setThemeColour,
	setVisible,
} from "@/lib/tf2/hud/layout";
import {
	type Deal,
	GAME,
	gamePanels,
	on,
	type Step,
	withParts,
	writeWith,
} from "./deal";
import { overGame, toneFor } from "./ink";
import { drawnBox } from "./room";
import { paintLabels, tintPlates } from "./theme";

const WHITE = "#ffffff";

/** The colour of a number over the game, when the theme's own cannot be read. */
function loud(layout: HudLayout, { palette }: Deal, plain?: boolean) {
	const { numbers } = layout.theme.colours;
	if (numbers ? overGame(numbers) : plain) {
		return;
	}
	return overGame(palette.numbers) ? palette.numbers : WHITE;
}

/** The middle of the health panel, where TF2's cross stands. */
const HEALTH_MIDDLE = { x: 100.5, y: 60.5 };
/** Three of the widest digits, and a little air. */
const digits = (size: number) => Math.ceil(size * 0.64 * 3) + 4;

const at = (offset: number) => ({
	align: "start" as const,
	offset: Math.round(offset),
});

const square = (left: number, middle: number, size: number): PanelStyle => ({
	placement: {
		tall: size,
		wide: size,
		x: at(left),
		y: at(middle - size / 2),
	},
});

const HIDDEN: PanelStyle = { visible: false };

/** Where the maker's health stands inside its panel now. */
function healthMiddle(layout: HudLayout, { defaults }: Deal) {
	const health = gamePanels(layout, defaults).find(
		({ def }) => def.id === "health"
	);
	const box = health && drawnBox(health, layout);
	return box && box.wide > 0
		? {
				x: box.left - health.frame.left + box.wide / 2,
				y: box.top - health.frame.top + box.tall / 2,
			}
		: HEALTH_MIDDLE;
}

/** Overheal and low health light the number, where TF2 used the cross. */
function lightHealth(layout: HudLayout, { keep, palette }: Deal): HudLayout {
	const { healthBuffed, healthLow } = layout.theme.colours;
	return keep.has("colours")
		? layout
		: setThemeColour(
				setThemeColour(layout, "healthBuffed", healthBuffed ?? palette.buffed),
				"healthLow",
				healthLow ?? palette.low
			);
}

export const rollHealth: Step = (layout, deal) => {
	const { dice, keep } = deal;
	const { healthBuffed, healthLow } = layout.theme.colours;
	const lit = !keep.has("colours") || Boolean(healthBuffed && healthLow);
	// A number that cannot change colour needs the cross that drains beside it.
	const cross = !layout.toggles.minmode && (!lit || dice.chance(0.45));
	const size = cross ? dice.int(26, 34) : dice.int(30, 42);
	const outline = dice.chance(0.5);
	const { font, layout: ready } = writeWith(
		layout,
		"numbers",
		elementStyle(layout, GAME, "health")?.parts?.value?.font,
		{
			...(outline ? { outline } : { shadow: true }),
			size,
			weight: 700,
		}
	);
	const icon = Math.round(size * 0.8);
	const gap = 4;
	const wide = digits(size);
	const middle = healthMiddle(layout, deal);
	const tall = size + 4;
	const left = middle.x - (cross ? icon + gap + wide : wide) / 2;
	const y = Math.max(middle.y, tall / 2);
	const colour = loud(ready, deal);
	const next = withParts(ready, "health", {
		bonus: HIDDEN,
		cross: cross ? square(left, y, icon) : HIDDEN,
		crossBg: cross ? square(left - 2, y, icon + 4) : HIDDEN,
		max: HIDDEN,
		value: {
			...(colour ? { colour } : {}),
			font,
			placement: {
				tall,
				wide,
				x: at(left + (cross ? icon + gap : 0)),
				y: at(y - tall / 2),
			},
		},
	});
	return lightHealth(next, deal);
};

const CLIP = ["clip", "noClip"] as const;

export const rollAmmo: Step = (layout, deal) => {
	const { dice, palette } = deal;
	const plain = layout.toggles.minmode || dice.chance(0.4);
	const was = elementStyle(layout, GAME, "ammo")?.parts;
	const big = { size: dice.int(34, 42), weight: 700 };
	const small = { size: dice.int(16, 18), weight: 700 };
	const { numbers } = layout.theme.colours;
	const readable = plain
		? loud(layout, deal, true)
		: numbers && !toneFor(palette.tone, [numbers]) && WHITE;
	const paint = readable ? { colour: readable } : {};
	let next = layout;
	const parts: Record<string, PanelStyle> = plain
		? { bg: HIDDEN, low: HIDDEN }
		: {};
	const write = (part: string, style: Omit<FontStyle, "font">) => {
		const written = writeWith(next, "numbers", was?.[part]?.font, style);
		next = written.layout;
		parts[part] = { ...paint, font: written.font };
	};
	for (const part of CLIP) {
		write(part, big);
	}
	write("reserve", small);
	next = withParts(next, "ammo", parts);
	return plain ? next : tintPlates(next, "ammo", palette);
};

const PLATED = ["uber", "metal", "itemMeter"] as const;

export const rollMeters: Step = (layout, deal) => {
	const { dice, palette } = deal;
	const plain = layout.toggles.minmode || dice.chance(0.45);
	const label = writeWith(
		layout,
		"text",
		elementStyle(layout, GAME, "uber")?.parts?.label?.font,
		{ shadow: true, size: dice.int(11, 12), weight: 500 }
	);
	const item = writeWith(
		label.layout,
		"small",
		elementStyle(layout, GAME, "itemMeter")?.parts?.label?.font,
		{ shadow: true, size: 8, weight: 700 }
	);
	const metal = writeWith(
		item.layout,
		"numbers",
		elementStyle(layout, GAME, "metal")?.parts?.value?.font,
		{ shadow: true, size: dice.int(18, 21), weight: 700 }
	);
	let next = metal.layout;
	for (const element of PLATED) {
		next = withParts(next, element, plain ? { bg: HIDDEN } : {});
	}
	next = setFontStyle(next, on("uber", "label"), label.font);
	next = setFontStyle(next, on("itemMeter", "label"), item.font);
	next = setFontStyle(next, on("metal", "value"), metal.font);
	if (plain) {
		next = setColour(next, on("metal", "value"), loud(next, deal));
		next = setVisible(
			next,
			on("uber", "clusterIcon"),
			dice.chance(0.5) ? undefined : false
		);
	} else {
		next = tintPlates(next, "meters", palette);
	}
	return paintLabels(next, palette);
};
