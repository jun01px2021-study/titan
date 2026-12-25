// The slot machines of the casino (living-casino.ts, #1836): where they stand,
// how a reel turns behind its window and how the lever comes down. The numbers
// are those of tools/theme-art/scenes/casino_night.py, whose pictures these
// are drawn over.
import { type Cell, part, type Spot, soft, stamp } from "./living-parts";

export interface CasinoView {
	/** The camera: pixels for one unit at one unit, and which way it looks. */
	lens: number;
	pitch: number;
	/** What of each machine is in the view. */
	seen: Readonly<Partial<Record<SlotName, SlotSeen>>>;
	tall: number;
	wide: number;
	yaw: number;
}

export type SlotName = "big" | "left" | "right";

interface SlotSeen {
	/** Its lever in the layers, and the left edge of it on the sheet. */
	lever?: { at: Cell; from: number };
	/** The corners of the window over its reels. */
	pane: readonly Spot[];
}

export interface Slot {
	at: readonly [x: number, y: number, z: number];
	size: number;
	/** Its place on the sheet of reels: the red ones, or the blue ones. */
	skin: 0 | 1;
	/** Which way it is turned, in degrees. */
	turn: number;
}

/** The three that play. The large one is in the middle of the hall. */
export const SLOTS: Readonly<Record<SlotName, Slot>> = {
	big: { at: [-2623, 4600, 494], size: 5.2, skin: 0, turn: 180 },
	left: { at: [-2775, 3988, 500], size: 1.35, skin: 1, turn: 216 },
	right: { at: [-2471, 3988, 500], size: 1.35, skin: 0, turn: 144 },
};
const EYE = [-2623, 3760, 572] as const;

/** What a reel can stop at: the same picture on each reel, in turns. */
const STOPS = [
	[0.135, 0.3, 0.735],
	[0.3, 0.58, 0.58],
	[0.435, 0.735, 0.89],
	[0.58, 0.9, 0.3],
	[0.735, 0.135, 0.445],
	[0.895, 0.445, 0.135],
] as const;
/** The sevens that win. */
const SEVEN = 0;

/** One strip of the sheet, and the part of it that is once round. */
const STRIP = 92;
const ROUND = 512;
/** Where the reels are in a machine, from the viewer's left. */
const REELS = [10.9, 3.5, -3.9] as const;
const REEL = { deep: 19.85, high: 33.2, radius: 7.2, wide: 7 } as const;
/** The part of a turn in one degree, and the degrees one slice covers. */
const DEGREE = 0.002_633;
const SLICE = 15;
/** The lever: its foot in the machine, and how far up its ball is. */
const LEVER = { across: -20.6, ball: 27.3, deep: 8.6, foot: 33, top: -22.2 };

/** Seconds: the lever, then the first reel stops, then each other one. */
const PULL = 0.9;
const START = 0.34;
const FIRST = 1.5;
const EACH = 0.5;
/** How long one spin takes, from the lever to the last reel. */
export const SPIN = START + FIRST + EACH * 2;
/** Turns in a second from which a reel is a blur. */
const FAST = 1.5;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Where a place of the hall is on the layers, and how large a unit is. */
export const seen = (view: CasinoView, x: number, y: number, z: number) => {
	const [yaw, pitch] = [rad(view.yaw), rad(view.pitch)];
	const [dx, dy, dz] = [x - EYE[0], y - EYE[1], z - EYE[2]];
	const ahead = dx * Math.cos(yaw) + dy * Math.sin(yaw);
	const far = Math.max(40, ahead * Math.cos(pitch) - dz * Math.sin(pitch));
	const up = ahead * Math.sin(pitch) + dz * Math.cos(pitch);
	const right = dx * Math.sin(yaw) - dy * Math.cos(yaw);
	return {
		unit: view.lens / far,
		x: view.wide / 2 + (right * view.lens) / far,
		y: view.tall / 2 - (up * view.lens) / far,
	};
};

/** How much of a place shows, 0 to 1: the small machines hide what is behind. */
export const inSight = (x: number, y: number) =>
	y < SLOTS.left.at[1]
		? 1
		: part((0.51 - Math.abs(x - EYE[0]) / (y - EYE[1])) / 0.04);

/** A place on a machine, in the hall. */
export const placeOn = (
	{ at, size, turn }: Slot,
	x: number,
	y: number,
	z: number
) => {
	const [cos, sin] = [Math.cos(rad(turn)), Math.sin(rad(turn))];
	return [
		at[0] + (x * cos - y * sin) * size,
		at[1] + (x * sin + y * cos) * size,
		at[2] + z * size,
	] as const;
};

/** What the three reels of a machine do: from where to where, since when. */
export interface Play {
	born: number;
	from: readonly number[];
	to: readonly number[];
}

/** The reels as the still pictures have them: a cherry, a seven and a bar. */
export const atRest = (): Play => ({
	born: Number.NEGATIVE_INFINITY,
	from: [0.58, 0.3, 0.58],
	to: [0.58, 0.3, 0.58],
});

/** A new spin. Only a win stops at three of a kind. */
export function spinFrom(last: Play, clock: number, win: boolean): Play {
	const roll = () => Math.floor(Math.random() * STOPS.length);
	const first = roll();
	const stops = win
		? [SEVEN, SEVEN, SEVEN]
		: [first, roll(), (first + 1 + (roll() % (STOPS.length - 1))) % 6];
	const from = last.to.map((at) => at - Math.floor(at));
	return {
		born: clock,
		from,
		// Down is back along the strip. Each reel turns longer than the last.
		to: from.map((_, i) => (STOPS[stops[i] ?? 0]?.[i] ?? 0) - 4 - i * 2),
	};
}

/** Where a reel is, in turns, and how fast it goes. */
const reelAt = ({ born, from, to }: Play, reel: number, clock: number) => {
	const life = FIRST + EACH * reel;
	const gone = part((clock - born - START) / life);
	const [start, end] = [from[reel] ?? 0, to[reel] ?? 0];
	const left = (1 - gone) ** 2.2;
	const speed = gone > 0 ? (2.2 * (start - end) * (1 - gone) ** 1.2) / life : 0;
	return { at: end + (start - end) * left, speed };
};

/** One reel as slices of its drum, each a flat piece of the strip. */
function drawReel(
	pen: CanvasRenderingContext2D,
	view: CasinoView,
	sheet: HTMLImageElement,
	{
		at,
		reel,
		slot,
		speed,
	}: {
		at: number;
		reel: number;
		slot: Slot;
		speed: number;
	}
) {
	const left = REELS[reel] ?? 0;
	const strip = slot.skin * 6 + (speed > FAST ? 3 : 0) + reel;
	const corner = (x: number, degrees: number) =>
		seen(
			view,
			...placeOn(
				slot,
				x,
				REEL.deep + REEL.radius * Math.cos(rad(degrees)),
				REEL.high + REEL.radius * Math.sin(rad(degrees))
			)
		);
	const tall = SLICE * DEGREE * ROUND;
	for (let top = 90; top > -90; top -= SLICE) {
		const from = corner(left, top);
		const right = corner(left - REEL.wide, top);
		const under = corner(left, top - SLICE);
		const turn = at - top * DEGREE;
		pen.save();
		pen.transform(
			(right.x - from.x) / STRIP,
			(right.y - from.y) / STRIP,
			(under.x - from.x) / tall,
			(under.y - from.y) / tall,
			from.x,
			from.y
		);
		// A little longer than its slice, so no line shows between two.
		pen.drawImage(
			sheet,
			strip * STRIP,
			(turn - Math.floor(turn)) * ROUND,
			STRIP,
			tall + 2,
			0,
			0,
			STRIP,
			tall + 2
		);
		pen.restore();
	}
}

/** The reels of a machine behind its window, darker where they turn away. */
export function drawReels(
	pen: CanvasRenderingContext2D,
	view: CasinoView,
	sheet: HTMLImageElement,
	{ clock, name, play }: { clock: number; name: SlotName; play: Play }
) {
	const pane = view.seen[name]?.pane ?? [];
	if (pane.length < 3) {
		return;
	}
	pen.save();
	pen.beginPath();
	for (const [x, y] of pane) {
		pen.lineTo(x, y);
	}
	pen.clip();
	for (const reel of REELS.keys()) {
		drawReel(pen, view, sheet, {
			reel,
			slot: SLOTS[name],
			...reelAt(play, reel, clock),
		});
	}
	const [high, low] = [
		Math.min(...pane.map(([, y]) => y)),
		Math.max(...pane.map(([, y]) => y)),
	];
	const shade = pen.createLinearGradient(0, high, 0, low);
	shade.addColorStop(0, "rgb(20 12 8 / 0.7)");
	shade.addColorStop(0.3, "rgb(20 12 8 / 0)");
	shade.addColorStop(0.72, "rgb(20 12 8 / 0)");
	shade.addColorStop(1, "rgb(20 12 8 / 0.6)");
	pen.fillStyle = shade;
	pen.fillRect(0, high, view.wide, low - high);
	pen.restore();
}

/** How far the lever is down, 0 to 1: quickly down, slowly back. */
const pulledAt = (age: number) =>
	soft(age / 0.3) * (1 - soft((age - 0.36) / (PULL - 0.36)));

/** The lever: its picture at rest, turned about its foot when it is pulled. */
export function drawLever(
	pen: CanvasRenderingContext2D,
	view: CasinoView,
	sheet: HTMLImageElement,
	{ clock, name, play }: { clock: number; name: SlotName; play: Play }
) {
	const lever = view.seen[name]?.lever;
	if (!lever) {
		return;
	}
	const { at, from } = lever;
	const [left, top, wide, tall] = at;
	const pulled = pulledAt(clock - play.born) * 72;
	if (pulled < 0.1) {
		pen.drawImage(sheet, from, 0, wide, tall, left, top, wide, tall);
		return;
	}
	const slot = SLOTS[name];
	const { across, ball, deep, foot, top: end } = LEVER;
	const tip = (degrees: number) =>
		seen(
			view,
			...placeOn(
				slot,
				end,
				deep + ball * Math.sin(rad(degrees)),
				foot + ball * Math.cos(rad(degrees))
			)
		);
	const hub = seen(view, ...placeOn(slot, across, deep, foot));
	const [rest, now] = [tip(0), tip(pulled)];
	const [was, is] = [
		Math.atan2(rest.y - hub.y, rest.x - hub.x),
		Math.atan2(now.y - hub.y, now.x - hub.x),
	];
	const long =
		Math.hypot(now.x - hub.x, now.y - hub.y) /
		Math.hypot(rest.x - hub.x, rest.y - hub.y);
	// The ball ends this far down its picture; the rod is what is under it.
	const round = Math.min(
		tall - 1,
		Math.ceil(rest.y - top + 3.4 * slot.size * rest.unit)
	);
	pen.save();
	pen.translate(hub.x, hub.y);
	pen.rotate(is);
	pen.scale(long, 1);
	pen.rotate(-was);
	pen.translate(-hub.x, -hub.y);
	pen.drawImage(
		sheet,
		from,
		round,
		wide,
		tall - round,
		left,
		top + round,
		wide,
		tall - round
	);
	pen.restore();
	const grown = now.unit / rest.unit;
	stamp(pen, sheet, [from, 0, wide, round], {
		wide: wide * grown,
		x: now.x + (left + wide / 2 - rest.x) * grown,
		y: now.y + (top + round / 2 - rest.y) * grown,
	});
}
