// Whether the parts of a rolled HUD have room (#1660): what each one really
// draws, inside its often much larger panel, in every class and game mode and
// on every screen ratio. The pictures' edges are measured, the text is sized
// by its widest digits.

import type { HudLayout, ScreenRect } from "@hype/tf-hud";
import type { HudDefaults } from "@hype/tf-hud/server";
import type { TfClass } from "@hype/tf-stage";

import type { BoardElement, BoardPanel } from "@/lib/tf2/hud/frames";
import { screenExtent } from "@/lib/tf2/hud/geometry";
import { RATIOS } from "@/lib/tf2/hud/look";
import { inMoment, type PreviewState, START_STATE } from "@/lib/tf2/hud/moment";
import {
	settingBool,
	settingFont,
	settingNumber,
} from "@/lib/tf2/hud/setting-values";
import { GAME, gamePanels } from "./deal";

const EMPTY: ScreenRect = { left: 0, tall: 0, top: 0, wide: 0 };

const right = (box: ScreenRect) => box.left + box.wide;
const bottom = (box: ScreenRect) => box.top + box.tall;

function between(
	left: number,
	top: number,
	end: number,
	low: number
): ScreenRect {
	return {
		left,
		tall: Math.max(0, low - top),
		top,
		wide: Math.max(0, end - left),
	};
}

const overlap = (a: ScreenRect, b: ScreenRect) =>
	between(
		Math.max(a.left, b.left),
		Math.max(a.top, b.top),
		Math.min(right(a), right(b)),
		Math.min(bottom(a), bottom(b))
	);

const area = (box: ScreenRect) => box.wide * box.tall;

function around(boxes: readonly (ScreenRect | undefined)[]): ScreenRect {
	const drawn = boxes.filter((box) => box !== undefined && area(box) > 0);
	if (drawn.length === 0) {
		return EMPTY;
	}
	const all = drawn as ScreenRect[];
	return between(
		Math.min(...all.map(({ left }) => left)),
		Math.min(...all.map(({ top }) => top)),
		Math.max(...all.map(right)),
		Math.max(...all.map(bottom))
	);
}

/** The part of a picture that is not see-through, as shares of its panel. */
type Inset = readonly [
	left: number,
	top: number,
	right: number,
	bottom: number,
];

const inset = (box: ScreenRect, [l, t, r, b]: Inset): ScreenRect =>
	between(
		box.left + box.wide * l,
		box.top + box.tall * t,
		box.left + box.wide * r,
		box.top + box.tall * b
	);

/** How wide the widest digit and how tall a line of digits is, for size 1. */
const DIGIT_WIDE = 0.64;
const DIGIT_TALL = 0.8;
/** A letter of the widest text font. */
const LETTER_WIDE = 0.45;

/** Where a label's text of this many characters can be, inside its panel. */
function textBox(
	panel: BoardPanel | undefined,
	characters: number,
	each = DIGIT_WIDE
): ScreenRect | undefined {
	if (!panel?.shown) {
		return;
	}
	const { frame } = panel;
	const size = panel.style?.font?.size ?? panel.defaults?.face?.tall ?? 0;
	const align = (panel.defaults?.textAlignment ?? "west").toLowerCase();
	const wide = Math.min(frame.wide, characters * each * size);
	const tall = Math.min(frame.tall, size * DIGIT_TALL);
	const share = (low: string, high: string) => {
		if (align.includes(low)) {
			return 0;
		}
		return align.includes(high) ? 1 : 0.5;
	};
	return {
		left: frame.left + (frame.wide - wide) * share("west", "east"),
		tall,
		top: frame.top + (frame.tall - tall) * share("north", "south"),
		wide,
	};
}

const partOf = (element: BoardElement, id: string) =>
	element.parts.find(({ def }) => def.id === id);

const shownFrame = (element: BoardElement, id: string) => {
	const part = partOf(element, id);
	return part?.shown ? part.frame : undefined;
};

/** A plate when it is drawn, or else what stands without it. */
function onPlateOr(
	element: BoardElement,
	plate: Inset,
	bare: (element: BoardElement) => ScreenRect
): ScreenRect {
	const bg = shownFrame(element, "bg");
	return bg ? inset(bg, plate) : bare(element);
}

/** Two names, the assister's and a weapon. */
const FEED_LETTERS = 24;
const FEED_BOLD = 0.5;
const FEED_ICON = 96;
const FEED_EDGES = 20;
const SMALL_FACE = { family: "Verdana", tall: 9, weight: 900 };

function feedBox(element: BoardElement, layout: HudLayout): ScreenRect {
	const { frame } = element;
	const { size } = settingFont(element, "font", layout, SMALL_FACE);
	const lines = settingNumber(element, "lines", 4);
	const line =
		settingNumber(element, "lineHeight", 16) +
		settingNumber(element, "lineSpacing", 4);
	const wide = Math.min(
		frame.wide,
		FEED_LETTERS * FEED_BOLD * size +
			FEED_ICON * settingNumber(element, "iconScale", 0.35) +
			FEED_EDGES
	);
	return {
		left: settingBool(element, "rightAligned", true)
			? right(frame) - wide
			: frame.left,
		tall: lines * line,
		top: frame.top,
		wide,
	};
}

/** A box this far from the middle of the element's own. */
const middle = (
	{ frame }: BoardElement,
	half: number,
	top: number,
	low: number
) => {
	const centre = frame.left + frame.wide / 2;
	return between(
		centre - half,
		frame.top + top,
		centre + half,
		frame.top + low
	);
};

/** What each element really draws. */
const DRAWS: Readonly<
	Record<string, (element: BoardElement, layout: HudLayout) => ScreenRect>
> = {
	ammo: (element) =>
		onPlateOr(element, [0.05, 0.06, 0.945, 0.93], () =>
			around([
				textBox(partOf(element, "clip"), 2),
				textBox(partOf(element, "noClip"), 3),
				textBox(partOf(element, "reserve"), 3),
			])
		),
	bowCharge: ({ frame }) => frame,
	buildings: ({ frame }) =>
		between(frame.left, frame.top, frame.left + 160, frame.top + 153),
	capture: ({ frame }) => frame,
	chat: (element) => shownFrame(element, "history") ?? EMPTY,
	controlPoints: (element) => middle(element, 101, 0, 33),
	crosshair: (element) => middle(element, 9, 16, 34),
	demoCharge: ({ frame }) => frame,
	disguise: (element) => partOf(element, "bg")?.frame ?? element.frame,
	flags: (element) =>
		middle(element, 140, element.frame.tall - 75, element.frame.tall),
	healTarget: ({ frame }) => frame,
	health: (element) =>
		around([
			textBox(partOf(element, "value"), 3),
			shownFrame(element, "cross"),
			shownFrame(element, "crossBg"),
		]),
	itemMeter: (element) =>
		onPlateOr(element, [0.276, 0.15, 0.72, 0.84], () =>
			around([shownFrame(element, "label"), shownFrame(element, "meter")])
		),
	killfeed: feedBox,
	kothTimer: (element) => middle(element, 85, 9, 42),
	metal: (element) =>
		onPlateOr(element, [0.11, 0.125, 0.78, 0.875], () =>
			around([
				textBox(partOf(element, "value"), 3),
				shownFrame(element, "icon"),
			])
		),
	playerClass: ({ frame }) =>
		between(frame.left, bottom(frame) - 160, frame.left + 109, bottom(frame)),
	roundCounter: (element) => middle(element, 67, 0, 35),
	targetId: ({ frame }) => frame,
	timer: (element) => middle(element, 39, 9, 42),
	uber: (element) =>
		onPlateOr(element, [0.03, 0.148, 0.97, 0.848], () =>
			around([
				shownFrame(element, "clusterIcon"),
				textBox(partOf(element, "label"), 16, LETTER_WIDE),
				shownFrame(element, "meter"),
			])
		),
};

/** The number of the last hit is a part of the damage numbers' whole screen. */
const LAST_DAMAGE = "lastDamage";

/**
 * What the board leaves out of most moments and the game does not: the name
 * under the crosshair, and the meter many weapons of other classes have.
 */
const COMES_UP: Readonly<
	Record<string, ((state: PreviewState) => boolean) | undefined>
> = {
	healTarget: ({ cls }) => cls === "medic",
	itemMeter: ({ cls }) => cls !== "engineer",
	targetId: () => true,
};

export interface Block {
	box: ScreenRect;
	id: string;
	/** When it is on the screen. */
	when: (state: PreviewState) => boolean;
}

export function drawnBox(
	element: BoardElement,
	layout: HudLayout
): ScreenRect | undefined {
	return DRAWS[element.def.id]?.(element, layout);
}

/** Everything a HUD draws that the check knows, on one ratio. */
export function blocksOf(
	layout: HudLayout,
	defaults: HudDefaults,
	ratio: number
): Block[] {
	const elements = gamePanels(layout, defaults, ratio);
	const blocks = elements
		.filter(({ shown }) => shown)
		.flatMap((element) => {
			const box = drawnBox(element, layout);
			const { id } = element.def;
			return box && area(box) > 0
				? [
						{
							box,
							id,
							when: (state: PreviewState) =>
								COMES_UP[id]?.(state) ??
								inMoment(
									GAME,
									{ element: id },
									element.defaults?.visible,
									state
								),
						},
					]
				: [];
		});
	const damage = elements.find(({ def }) => def.id === "damage");
	const last = damage?.shown
		? textBox(partOf(damage, LAST_DAMAGE), 4)
		: undefined;
	return last
		? [...blocks, { box: last, id: LAST_DAMAGE, when: () => true }]
		: blocks;
}

/** What a roll places or sizes; two others that touch are TF2's business. */
const ROLLED = new Set([
	"ammo",
	"bowCharge",
	"chat",
	"crosshair",
	"demoCharge",
	"health",
	"itemMeter",
	"killfeed",
	LAST_DAMAGE,
	"metal",
	"uber",
]);

const CLASSES: readonly TfClass[] = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
];

/** Every class in every game mode. */
const MOMENTS: readonly PreviewState[] = CLASSES.flatMap((cls) =>
	(["ctf", "cp", "koth"] as const).map((objective) => ({
		...START_STATE,
		cls,
		objective,
	}))
);

/** How much of the screen each pair shares, and how much hangs over an edge. */
export type Clashes = ReadonlyMap<string, number>;

export function clashesOf(layout: HudLayout, defaults: HudDefaults): Clashes {
	const found = new Map<string, number>();
	const add = (key: string, shared: number) => {
		if (shared > 0) {
			found.set(key, Math.max(found.get(key) ?? 0, shared));
		}
	};
	for (const { value } of RATIOS) {
		const screen = { left: 0, top: 0, ...screenExtent(value) };
		const blocks = blocksOf(layout, defaults, value);
		for (const [at, a] of blocks.entries()) {
			if (ROLLED.has(a.id)) {
				add(`${a.id} off screen`, area(a.box) - area(overlap(a.box, screen)));
			}
			for (const b of blocks.slice(at + 1)) {
				const shared =
					ROLLED.has(a.id) || ROLLED.has(b.id)
						? area(overlap(a.box, b.box))
						: 0;
				if (
					shared > 0 &&
					MOMENTS.some((moment) => a.when(moment) && b.when(moment))
				) {
					add([a.id, b.id].sort().join(" + "), shared);
				}
			}
		}
	}
	return found;
}

/** Less than a unit of the 480 tall screen is rounding. */
const ROUNDING = 1;

/** How much worse the clashes are than what is allowed. */
export function worse(now: Clashes, allowed: readonly Clashes[]): number {
	let sum = 0;
	for (const [key, shared] of now) {
		const most = Math.max(
			0,
			...allowed.map((clashes) => clashes.get(key) ?? 0)
		);
		sum += shared > most + ROUNDING ? shared - most : 0;
	}
	return sum;
}

const INSIDE = 0.15;

/** Whether the health number stands on TF2's pale cross. */
export function numberOnCross(health: BoardElement): boolean {
	const cross = shownFrame(health, "cross");
	const number = textBox(partOf(health, "value"), 1);
	if (!(cross && number)) {
		return false;
	}
	const pale = inset(cross, [INSIDE, INSIDE, 1 - INSIDE, 1 - INSIDE]);
	return area(overlap(pale, number)) > 0;
}
