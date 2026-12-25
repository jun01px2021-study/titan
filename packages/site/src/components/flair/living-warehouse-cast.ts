// What moves in the Mann Co. warehouse (living-warehouse.ts, #1836): the lamps
// on their long cables, and the crates with their lids, their light and their
// hats. Places are in pixels of the layers, lengths in units of the hall. The
// pictures are drawn by tools/theme-art, which stacks its stills the same way.
import { type Cell, part, type Spot, stamp } from "./living-parts";

type Pen = CanvasRenderingContext2D;
type Sheet = HTMLImageElement;

export interface Crate {
	/** Where its lid moves: left, top, how wide, and how tall. */
	box: Cell;
	/** The middle of its open top. */
	middle: Spot;
	/** The upper edge of its front, from left to right. */
	rim: readonly [Spot, Spot];
	/** Its row on the sheet of lids, from the top, and one lid's size there. */
	row: number;
	size: Spot;
	/** Pixels for one unit of the hall. */
	unit: number;
}

export interface Lamp {
	/** Where its cable is held, and where the lamp hangs at rest. */
	low: Spot;
	top: Spot;
	unit: number;
}

/** The steps of a lid on its sheet: shut, and up to wide open. */
const WIDE_OPEN = 6;
/** The cells of the hats' sheet, and how wide one is in the hall. */
const HAT_WIDE = 190;
const HAT_TALL = 170;
const HAT_UNITS = 96;
export const HATS = 6;
/** The light over an open crate, as wide as it is tall. */
const BEAM: Cell = [0, 0, 240, 240];
const BEAM_UNITS = 170;
/** A lamp's picture; the cable ends this much of it above its middle. */
const LAMP: Cell = [0, 0, 75, 150];
const LAMP_UNITS = 70.8;
const LAMP_ARM = 0.2;
/** The light in the air under a lamp. */
const CONE: Cell = [0, 0, 300, 300];
const CONE_UNITS = 520;
/** How long a cable is, and how far a lamp swings to each side. */
const CABLE = 270;
const SWING = 50;

/** One crate with its lid; `open` goes from 0 to 1. Its hat is `up` units over
 * the rim, behind the front of the crate. */
export function drawCrate(
	pen: Pen,
	art: { beam: Sheet; hats: Sheet; lids: Sheet },
	{ box, middle: [x, y], rim: [from, to], row, size, unit }: Crate,
	at?: { hat: number; open: number; turn: number; up: number }
) {
	const [left, top, width, height] = box;
	const step = Math.round(part(at?.open ?? 0) * WIDE_OPEN);
	const [wide, tall] = size;
	pen.drawImage(
		art.lids,
		step * wide,
		row,
		wide,
		tall,
		left,
		top,
		width,
		height
	);
	if (!(at && step)) {
		return;
	}
	pen.save();
	pen.beginPath();
	pen.moveTo(...from);
	pen.lineTo(...to);
	pen.lineTo(to[0], -9);
	pen.lineTo(from[0], -9);
	pen.clip();
	stamp(pen, art.beam, BEAM, {
		alpha: at.open,
		wide: BEAM_UNITS * unit,
		x,
		y: y - (BEAM_UNITS / 2) * unit,
	});
	stamp(pen, art.hats, [at.hat * HAT_WIDE, 0, HAT_WIDE, HAT_TALL], {
		turn: at.turn,
		wide: HAT_UNITS * unit,
		x,
		y: y - at.up * unit,
	});
	pen.restore();
}

/** One lamp, `swing` from -1 (right) to 1 (left), and its light in the air. */
export function drawLamp(
	pen: Pen,
	art: { cone: Sheet; lamp: Sheet },
	{ low, top, unit }: Lamp,
	{ power, swing }: { power: number; swing: number }
) {
	const turn = Math.asin((SWING / CABLE) * swing);
	const [middle, y] = low;
	const x = middle - swing * SWING * unit;
	pen.strokeStyle = "#14110f";
	pen.lineWidth = Math.max(1, 2.2 * unit);
	pen.beginPath();
	pen.moveTo(...top);
	pen.lineTo(x, y);
	pen.stroke();
	/** A picture whose upper part, `arm` pixels up, is at the cable's end. */
	const hang = (sheet: Sheet, cell: Cell, wide: number, alpha: number) => {
		const share = sheet === art.cone ? 0.5 : LAMP_ARM;
		const arm = (share * wide * cell[3]) / cell[2];
		stamp(pen, sheet, cell, {
			alpha,
			turn,
			wide,
			x: x - Math.sin(turn) * arm,
			y: y + Math.cos(turn) * arm,
		});
	};
	hang(art.cone, CONE, CONE_UNITS * unit, power);
	hang(art.lamp, LAMP, LAMP_UNITS * unit, 1);
}
