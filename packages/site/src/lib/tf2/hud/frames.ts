// Every panel of a screen as the board lays it out: where it sits in TF2's
// 480 unit space for the preview ratio, whether the HUD draws it with this
// layout (the engine's own rule), and the default and layout style it is
// drawn with.

import {
	type ElementDef,
	type ElementStyle,
	forcedBySwitch,
	type HudLayout,
	type Paint,
	type PanelDef,
	type PanelStyle,
	panelShown,
	type ScreenDef,
} from "@hype/tf-hud";
import type {
	ElementDefaults,
	HudDefaults,
	PanelDefaults,
} from "@hype/tf-hud/server";

import {
	type Extent,
	elementFrame,
	type Frame,
	panelRect,
	screenExtent,
} from "./geometry";
import { elementStyle, sameTarget, type Target } from "./layout";
import { rgbaColour } from "./scheme";

export interface BoardPanel {
	def: PanelDef;
	defaults: PanelDefaults | undefined;
	frame: Frame;
	/** The shadow under a label: how far it lies from the text, and its colour. */
	shadow: { colour: string | undefined; left: number; top: number } | undefined;
	/** Whether the HUD draws it with this layout. */
	shown: boolean;
	style: PanelStyle | undefined;
	target: Target;
}

export interface BoardElement extends BoardPanel {
	def: ElementDef;
	defaults: ElementDefaults | undefined;
	parts: BoardPanel[];
	style: ElementStyle | undefined;
}

/** Where TF2 puts a label's shadow, measured from the label. */
function shadowOf(
	defaults: PanelDefaults | undefined,
	parent: Extent
): BoardPanel["shadow"] {
	if (!defaults?.shadow) {
		return;
	}
	const text = panelRect(defaults, undefined, parent);
	const under = panelRect(defaults.shadow, undefined, parent);
	return {
		colour: rgbaColour(defaults.shadow.colour),
		left: under.left - text.left,
		top: under.top - text.top,
	};
}

function partPanels(
	def: ElementDef,
	frame: Frame,
	layout: HudLayout,
	screen: ScreenDef,
	defaults: ElementDefaults | undefined
): BoardPanel[] {
	const style = elementStyle(layout, screen.id, def.id);
	const parent = { tall: frame.tall, wide: frame.wide };
	return def.parts.map((part) => {
		const partStyle = style?.parts?.[part.id];
		const partDefaults = defaults?.parts[part.id];
		const rect = panelRect(partDefaults, partStyle?.placement, parent);
		return {
			def: part,
			defaults: partDefaults,
			frame: {
				...rect,
				left: frame.left + rect.left,
				parent,
				parentLeft: frame.left,
				parentTop: frame.top,
				top: frame.top + rect.top,
			},
			shadow: shadowOf(partDefaults, parent),
			shown: panelShown(part, partStyle, layout.toggles, screen.id),
			style: partStyle,
			target: { element: def.id, part: part.id, screen: screen.id },
		};
	});
}

/** The elements of a screen and their parts, laid out for a ratio. */
export function screenPanels(
	screen: ScreenDef,
	defaults: HudDefaults,
	layout: HudLayout,
	ratio: number
): BoardElement[] {
	const screenDefaults = defaults[screen.id];
	const lookup = (def: ElementDef) => ({
		defaults: screenDefaults[def.id],
		placement: elementStyle(layout, screen.id, def.id)?.placement,
	});
	return screen.elements.map((def) => {
		const style = elementStyle(layout, screen.id, def.id);
		const element = screenDefaults[def.id];
		const frame = elementFrame(screen, def, ratio, lookup);
		const forced = forcedBySwitch(layout, screen.id, def.id);
		return {
			def,
			defaults: element,
			frame,
			parts: partPanels(def, frame, layout, screen, element),
			shadow: shadowOf(element, screenExtent(ratio)),
			shown: panelShown(def, style, layout.toggles, screen.id, forced),
			style,
			target: { element: def.id, screen: screen.id },
		};
	});
}

/** The element or part a target names. */
export function findPanel(
	elements: readonly BoardElement[],
	target: Target | undefined
): BoardPanel | undefined {
	if (!target) {
		return;
	}
	const element = elements.find((entry) => entry.def.id === target.element);
	if (!target.part) {
		return element;
	}
	return element?.parts.find((part) => sameTarget(part.target, target));
}

/** Off until the game or the layout turns it on: TF2 hides it, or the HUD has to make it. */
export function offByDefault(panel: BoardPanel): boolean {
	return panel.defaults?.visible === "0" || Boolean(panel.def.create);
}

const CONTAINER_SHARE = 0.25;

function area(frame: Frame): number {
	return frame.wide * frame.tall;
}

/**
 * An element that spans a large part of the screen (the kill feed, the
 * building status, the scoreboard): only what it draws takes clicks, so the
 * elements in its empty space can still be picked.
 */
export function isContainer(frame: Frame, screen: Extent): boolean {
	return area(frame) >= CONTAINER_SHARE * screen.wide * screen.tall;
}

/** The order the board stacks elements in: large ones under small ones. */
export function drawOrder(elements: readonly BoardElement[]): BoardElement[] {
	return elements.toSorted((a, b) => area(b.frame) - area(a.frame));
}

/** The `visible` value that flips whether the HUD draws a panel. */
export function flippedVisible(
	panel: BoardPanel,
	layout: HudLayout
): boolean | undefined {
	if (panel.shown) {
		return false;
	}
	const { visible: _visible, ...rest } = panel.style ?? {};
	const own = Object.keys(rest).length > 0 ? rest : undefined;
	const { element, part, screen } = panel.target;
	const forced = !part && forcedBySwitch(layout, screen, element);
	return panelShown(panel.def, own, layout.toggles, screen, forced)
		? undefined
		: true;
}

/** Backgrounds and glows a part's name marks as lying under the rest. */
const UNDER = /bg$|background|bonus|border/i;
const PAINT_LAYER: Readonly<Record<Paint, number>> = {
	fill: 0,
	image: 1,
	none: 2,
	text: 3,
};

/** A panel's zpos; vgui reads a missing one as 0. */
function depth(part: BoardPanel): number {
	return Number.parseFloat(part.defaults?.zpos ?? "") || 0;
}

function layer(part: BoardPanel): number {
	return PAINT_LAYER[part.def.paint] - (UNDER.test(part.def.id) ? 0.5 : 0);
}

/**
 * The order the board stacks an element's parts in: by TF2's own zpos; parts
 * on one level stack fills, then images, then text.
 */
export function partOrder(parts: readonly BoardPanel[]): BoardPanel[] {
	return parts.toSorted((a, b) => depth(a) - depth(b) || layer(a) - layer(b));
}
