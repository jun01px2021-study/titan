// The doves of Medic's Lab (living-dovecote.ts, #1836).
// A dove sits on one of the perches, preens, looks round or takes a step, and
// flies to a free perch when it is told to. The pictures are drawn by
// tools/theme-art, which stacks its stills the same way.
import {
	between,
	type Cell,
	part,
	pick,
	repeat,
	soft,
	stamp,
} from "./living-parts";

type Pen = CanvasRenderingContext2D;
type Sheet = HTMLImageElement;

/** Where feet can stand, and how many pixels a unit of the room is there. */
export type Perch = readonly [x: number, y: number, unit: number];

/** The sheet: two rows for each kind, how it sits and the beat of its wings.
 * A cell has 4.7 pixels for one unit of the room. */
const SIZE = 220;
const DRAWN = 4.7;
/** From the middle of a cell down to the feet, and of a flight's cell down to
 * where the feet would stand, in the sheet's pixels. */
const FEET = 76;
const FLYING_FEET = 49;
/** On the sheet it is smaller in flight, so its open wings fit a cell. */
const OPEN = 1.41;
const POSES = [
	"sit",
	"look",
	"alert",
	"doze",
	"preen",
	"nibble",
	"puff",
	"crouch",
] as const;
type Pose = (typeof POSES)[number];
type Step = readonly [pose: Pose, seconds: number];

const PREEN: readonly Step[] = [
	["preen", 0.5],
	["nibble", 0.2],
	["preen", 0.18],
	["nibble", 0.2],
	["preen", 0.6],
	["nibble", 0.2],
	["preen", 0.4],
];
const LOOK: readonly Step[] = [["look", 2.6]];
const RUFFLE: readonly Step[] = [
	["puff", 0.8],
	["sit", 0.16],
	["puff", 0.3],
];
const ROUND: readonly Step[] = [
	["alert", 0.9],
	["look", 0.7],
	["alert", 0.6],
];
const DOZE: readonly Step[] = [["doze", 5]];
const MOVES = [PREEN, PREEN, LOOK, RUFFLE, ROUND, DOZE];

/** Seconds: before it takes off, for one picture of a beat, and for a step. */
const CROUCH = 0.24;
const BEAT = 0.036;
const HOP = 0.34;
/** How fast it flies, in units a second, and how long it takes at least. */
const SPEED = 190;
const SHORTEST = 0.9;

const poseAt = (steps: readonly Step[], age: number): Pose => {
	let end = 0;
	for (const [pose, seconds] of steps) {
		end += seconds;
		if (age < end) {
			return pose;
		}
	}
	return "sit";
};
const mixed = (from: number, to: number, much: number) =>
	from + (to - from) * much;

export function createDove(start: {
	/** Units it may step aside on its perch. */
	aside: number;
	kind: number;
	perch: Perch;
}) {
	const small = repeat([4, 11], between([1.5, 8]));
	const cell = (column: number, row: number): Cell => [
		column * SIZE,
		(start.kind * 2 + row) * SIZE,
		SIZE,
		SIZE,
	];
	let { perch } = start;
	let from: Perch | undefined;
	/** When this flight or step began. */
	let since = 0;
	let looks = Math.random() < 0.5 ? 1 : -1;
	let steps = LOOK;
	let began = Number.NEGATIVE_INFINITY;
	/** Units beside the middle of its perch: before and after a step. */
	let was = 0;
	let beside = 0;

	const lastsFor = ([x, y]: Perch, [toX, toY, unit]: Perch) =>
		Math.max(SHORTEST, Math.hypot(toX - x, toY - y) / unit / SPEED);

	const drawFlight = (pen: Pen, sheet: Sheet, clock: number, left: Perch) => {
		const age = clock - since - CROUCH;
		const life = lastsFor(left, perch);
		const gone = soft(age / life);
		const unit = mixed(left[2], perch[2], gone);
		const far = Math.hypot(perch[0] - left[0], perch[1] - left[1]);
		// It drops from the one perch and comes up to the other from below.
		const bow = Math.sin(gone * Math.PI) * Math.min(far * 0.13, 26 * unit);
		const rise = (perch[1] - left[1]) / Math.max(far, 1);
		const tip = rise * 0.4 + Math.cos(gone * Math.PI) * 0.22;
		stamp(pen, sheet, cell(Math.floor(age / BEAT) % 8, 1), {
			flat: looks,
			turn: tip * looks,
			wide: (SIZE / DRAWN) * unit * OPEN,
			x: mixed(left[0], perch[0], gone),
			y:
				mixed(left[1], perch[1], gone) +
				bow -
				(FLYING_FEET / DRAWN) * OPEN * unit,
		});
	};

	const drawSitting = (pen: Pen, sheet: Sheet, clock: number, on: Perch) => {
		const [x, y, unit] = on;
		const gone = from ? 0 : part((clock - since) / HOP);
		const up = was === beside ? 0 : Math.sin(gone * Math.PI) * 2.4;
		const pose = from ? "crouch" : poseAt(steps, clock - began);
		const wide = (SIZE / DRAWN) * unit;
		stamp(pen, sheet, cell(POSES.indexOf(pose), 0), {
			flat: looks,
			wide,
			x: x + mixed(was, beside, soft(gone)) * unit,
			y: y - (up + FEET / DRAWN) * unit,
		});
	};

	const act = (clock: number, what: readonly Step[]) => {
		steps = what;
		began = clock;
	};

	return {
		busy: (clock: number) => from !== undefined || clock - since < HOP,
		draw: (pen: Pen, sheet: Sheet, clock: number) => {
			if (from && clock - since > CROUCH) {
				drawFlight(pen, sheet, clock, from);
			} else {
				drawSitting(pen, sheet, clock, from ?? perch);
			}
		},
		flies: () => from !== undefined,
		/** Off to another perch. */
		fly: (clock: number, to: Perch) => {
			// It starts from where it stands, beside the middle of its perch.
			from = [perch[0] + beside * perch[2], perch[1], perch[2]];
			perch = to;
			since = clock;
			was = 0;
			beside = 0;
			looks = to[0] < from[0] ? -1 : 1;
		},
		move: (clock: number) => {
			if (from) {
				if (clock - since > CROUCH + lastsFor(from, perch)) {
					from = undefined;
					since = Number.NEGATIVE_INFINITY;
					act(clock, RUFFLE);
				}
				return;
			}
			if (!small.due(clock)) {
				return;
			}
			if (Math.random() < 0.3) {
				was = beside;
				beside = between([-start.aside, start.aside]);
				looks = beside < was ? -1 : 1;
				since = clock;
			} else {
				act(clock, pick(MOVES));
			}
		},
		on: () => perch,
		/** Something happens over there. */
		watch: (clock: number, x: number) => {
			if (!from) {
				looks = x < perch[0] ? -1 : 1;
				act(clock, ROUND);
			}
		},
	};
}
export type Dove = ReturnType<typeof createDove>;
