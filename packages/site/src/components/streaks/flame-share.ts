/**
 * The bookkeeping of flame-renderer.ts: how often the flames are drawn, which
 * of them are the same picture, and where each picture goes on the shared
 * canvas. Pure, so it is tested without a browser.
 */

import type { FlameLook } from "./flame-renderer";

/** The fire moves this often at most: a flame does not look better at 60. */
export const FLAME_GAP_MS = 1000 / 30;
/** The longest wait between two drawings, however slow the device. */
const LONGEST_GAP_MS = 200;
/** The part of the time the flames may take: a tenth. */
const COST_SHARE = 0.1;
/** With more flames than this in sight they are drawn less often. */
const MANY = 16;
const VERY_MANY = 32;
/** A frame that comes a moment early counts, or 30 a second becomes 20. */
const EARLY_MS = 4;

/**
 * How long to wait between two drawings: longer with many flames in sight,
 * and long enough that they take at most a tenth of the time (`cost`: the
 * milliseconds one drawing takes).
 */
export function flameGap(flames: number, cost: number): number {
	let gap = FLAME_GAP_MS;
	if (flames > MANY) {
		gap *= flames > VERY_MANY ? 2 : 1.5;
	}
	return Math.min(LONGEST_GAP_MS, Math.max(gap, cost / COST_SHARE));
}

export const flameDue = (now: number, last: number, gap: number): boolean =>
	now - last >= gap - EARLY_MS;

/** Whether a flame has to be drawn: in sight, and moving or not drawn yet. */
export const flameWanted = (
	flame: { settled: boolean; visible: boolean },
	page: { hidden: boolean; still: boolean }
): boolean => flame.visible && !page.hidden && !(page.still && flame.settled);

/** So many different fires for one look and colour. */
const SEEDS = 4;

/**
 * Where on the noise the `count`th flame burns. Neighbours burn differently;
 * every fourth one may share its picture.
 */
export const flameSeed = (count: number): number =>
	(((count % SEEDS) + 1) * 7.31) % 97;

interface Shape {
	canvas: { height: number; width: number };
	color: readonly number[] | null;
	look: FlameLook;
	seed: number;
}

/** One picture of a frame, and every flame that shows it. */
export interface FlamePicture<T> {
	all: T[];
	first: T;
	height: number;
	width: number;
}

const pictureKey = ({ canvas, color, look, seed }: Shape): string =>
	[
		canvas.width,
		canvas.height,
		seed,
		look.height,
		look.power,
		look.sparks,
		look.speed,
		color?.join(" "),
	].join("|");

/** The flames that look the same in one frame, together; an empty canvas has none. */
export function sharePictures<T extends Shape>(
	flames: Iterable<T>
): FlamePicture<T>[] {
	const pictures = new Map<string, FlamePicture<T>>();
	for (const flame of flames) {
		const { height, width } = flame.canvas;
		if (!(width > 0 && height > 0)) {
			continue;
		}
		const key = pictureKey(flame);
		const same = pictures.get(key);
		if (same) {
			same.all.push(flame);
		} else {
			pictures.set(key, { all: [flame], first: flame, height, width });
		}
	}
	return [...pictures.values()];
}

interface Size {
	height: number;
	width: number;
}

/** One filling of the shared canvas; `x` and `y` count from the top left. */
export interface FlameSheet<T> extends Size {
	cells: { item: T; x: number; y: number }[];
}

/** The side of the shared canvas, unless one picture is bigger. */
const SHEET_SIDE = 1024;

/**
 * Lays the pictures out in rows on as few sheets as will hold them, the tall
 * ones first, so each sheet is drawn in one pass and read back once.
 */
export function packSheets<T extends Size>(
	items: readonly T[],
	side = SHEET_SIDE
): FlameSheet<T>[] {
	const sheets: FlameSheet<T>[] = [];
	let sheet: FlameSheet<T> | undefined;
	let x = 0;
	let y = 0;
	let row = 0;
	for (const item of [...items].sort((a, b) => b.height - a.height)) {
		if (x > 0 && x + item.width > side) {
			x = 0;
			y += row;
			row = 0;
		}
		if (!sheet || (y > 0 && y + item.height > side)) {
			sheet = { cells: [], height: 0, width: 0 };
			sheets.push(sheet);
			x = 0;
			y = 0;
			row = 0;
		}
		sheet.cells.push({ item, x, y });
		x += item.width;
		row = Math.max(row, item.height);
		sheet.width = Math.max(sheet.width, x);
		sheet.height = Math.max(sheet.height, y + row);
	}
	return sheets;
}

/** The shared canvas grows in steps, so a page that scrolls seldom resizes it. */
const STEP = 64;
const roundUp = (value: number) => Math.ceil(value / STEP) * STEP;

/**
 * The size the shared canvas should have for a sheet: as it is while that
 * fits, smaller again when most of it is empty (all of it is copied when one
 * flame is read).
 */
export function canvasFor(have: Size, need: Size): Size {
	const fits = have.width >= need.width && have.height >= need.height;
	const size = { height: roundUp(need.height), width: roundUp(need.width) };
	const wasteful =
		have.width * have.height > 4 * Math.max(1, size.width * size.height);
	return fits && !wasteful ? have : size;
}
