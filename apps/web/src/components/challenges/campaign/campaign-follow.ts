// How the campaigns follow each other in one scroll (titan#1860): which one is
// in view, what holds the screen still while others are drawn, and the place
// in the list that a history entry keeps. Pure, so it can be tested.
import { foldWindow } from "@/components/steps/step-model";

import { type Campaign, hasBonus } from "./campaign-model";

/** The compact bar's height, and how far under it a campaign is in view. */
export const BAR_PX = 56;
const VIEW_LINE = 100;

/**
 * The campaign in view: the last one whose top is over a line close to the
 * top of the screen. When the page ends before the last campaign can get up
 * there, the line comes down over the last screen, so each gets its turn.
 */
export function campaignInView(
	/** Each campaign's top edge on the screen, in order. */
	tops: readonly number[],
	/** The height of the screen, and how far the page can still scroll. */
	{ height, left }: { height: number; left: number }
): number {
	const outOfReach = (tops.at(-1) ?? 0) - left > VIEW_LINE;
	const down = Math.min(1, Math.max(0, 1 - left / height));
	const line = outOfReach ? VIEW_LINE + (height - VIEW_LINE) * down : VIEW_LINE;
	return Math.max(
		0,
		tops.findLastIndex((top) => top <= line)
	);
}

/**
 * How far over its place (`landsAt`) a campaign's top can be while it is still
 * the one in view. `next`: how far under it the next one starts, null for the
 * last one, which stays in view below the list.
 */
export const deepestIn = (next: number | null, landsAt: number): number =>
	next === null ? Number.POSITIVE_INFINITY : next + landsAt - VIEW_LINE - 1;

/**
 * The campaign that must not move while others get their steps: the first one
 * still on screen. One without its steps grows downwards, so it only counts
 * while it takes half of the screen. -1: all are over the screen, and what
 * follows the list stays.
 */
export const steadyIndex = (
	rows: readonly { blank: boolean; bottom: number }[],
	height: number
): number => rows.findIndex((r) => r.bottom > (r.blank ? height / 2 : 0));

/** The first campaign and the ones around `id`: drawn from the start. */
export function drawnFirst(
	ids: readonly string[],
	id: string | null
): string[] {
	const at = id === null ? 0 : ids.indexOf(id);
	return [
		...new Set([...ids.slice(0, 2), ...ids.slice(at < 0 ? 0 : at, at + 2)]),
	];
}

/** Where to go on when `id` left the list: what came after it, else the end. */
export function afterGone(
	before: readonly string[],
	now: readonly string[],
	id: string
): string | null {
	const later = before.slice(before.indexOf(id) + 1);
	return later.find((other) => now.includes(other)) ?? now.at(-1) ?? null;
}

/** About as high as the campaign is once its steps are drawn. */
export function reservedHeight(campaign: Campaign): number {
	const [from, to] = foldWindow(campaign.steps.map((s) => s.state));
	return 400 + (to - from) * 72 + (hasBonus(campaign) ? 96 : 0);
}

/** Where in a campaign the viewer was, kept in the history entry. */
export interface Place {
	id: string;
	/** Pixels the campaign's top is over the place it lands on. */
	offset: number;
}

export const PLACE_KEY = "campaignPlace";

/** The offset a history entry kept for `id`, else its head. */
export function placeIn(state: unknown, id: string): number {
	const place = (state as Record<string, Place | undefined> | null)?.[
		PLACE_KEY
	];
	return place?.id === id && Number.isFinite(place.offset) ? place.offset : 0;
}
