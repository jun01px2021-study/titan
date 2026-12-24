// The crow of Sawmill in the Rain (#1836): it comes in from the side, sits,
// shakes the water off now and then, and leaves when it gets loud.
import {
	type Cell,
	part,
	repeat,
	type Spot,
	soft,
	stamp,
} from "./living-parts";

/** Its poses on the sheet, each in a square of this size, looking right. */
const SIZE = 160;
const POSES = [
	"sit",
	"peck",
	"open",
	"fold",
	"rise",
	"up",
	"down",
	"glide",
] as const;
type Pose = (typeof POSES)[number];

/** Its feet, from the middle of the square. */
const FEET = [-0.02, 0.325] as const;
/** What it does each time, and how many seconds each pose stays. */
const SHAKE: readonly Pose[] = [
	"fold",
	"open",
	"fold",
	"open",
	"fold",
	"open",
	"fold",
];
const PECK: readonly Pose[] = ["sit", "peck", "sit", "peck", "sit"];
const QUICK = 0.13;
const SLOW = 0.34;
const FLAP: readonly Pose[] = ["up", "down", "glide", "down"];
/** Seconds of a flight in or out, and of the first flight in. */
const FLIGHT = 1.9;
const FIRST = 3.6;
const AWAY = 9;

type State = "away" | "comes" | "leaves" | "sits";

export const crowArt = (night: boolean) => ({
	crows: `/themes/sawmill/crows-${night ? "night" : "day"}.webp`,
});

const cellOf = (pose: Pose): Cell => {
	const at = POSES.indexOf(pose);
	return [(at % 4) * SIZE, Math.floor(at / 4) * SIZE, SIZE, SIZE];
};

export function createCrow({
	from,
	perch,
	wide,
}: {
	/** Where it comes from, outside the picture on the right. */
	from: Spot;
	perch: Spot;
	/** How wide one pose is on the scene. */
	wide: number;
}) {
	const small = repeat([13, 21], 9);
	let state: State = "away";
	/** When this state began, and when it is back at the earliest. */
	let since = 0;
	let back = FIRST;
	let pecks = false;
	let shook = Number.NEGATIVE_INFINITY;

	const become = (next: State, clock: number) => {
		state = next;
		since = clock;
	};

	/** How far it is from its perch: 1 is out of the picture. */
	const farAt = (clock: number) => {
		const gone = part((clock - since) / FLIGHT);
		return state === "comes" ? 1 - soft(gone) ** 0.8 : gone ** 1.5;
	};

	const poseAt = (clock: number): Pose => {
		const age = clock - since;
		if (state === "sits") {
			const step = Math.floor((clock - shook) / (pecks ? SLOW : QUICK));
			return (pecks ? PECK : SHAKE)[step] ?? "sit";
		}
		if (state === "leaves" && age < 0.16) {
			return "rise";
		}
		if (state === "comes" && age > FLIGHT - 0.2) {
			return "open";
		}
		return FLAP[Math.floor(age / 0.085) % FLAP.length] ?? "glide";
	};

	return {
		busy: (clock: number) =>
			state === "comes" || state === "leaves" || clock - shook < 2,
		draw: (
			pen: CanvasRenderingContext2D,
			clock: number,
			sheet: HTMLImageElement
		) => {
			if (state === "away") {
				return;
			}
			const far = state === "sits" ? 0 : farAt(clock);
			// It looks to the left, and turns round to leave.
			const looks = state === "leaves" ? 1 : -1;
			// A bow under the straight way: it lands from below.
			const bow = Math.sin(far * Math.PI) * wide * 0.5;
			stamp(pen, sheet, cellOf(poseAt(clock)), {
				flat: looks,
				wide,
				x: perch[0] + (from[0] - perch[0]) * far - FEET[0] * wide * looks,
				y: perch[1] + (from[1] - perch[1]) * far + bow - FEET[1] * wide,
			});
		},
		move: (clock: number, loud: boolean) => {
			const over = clock - since > FLIGHT;
			if (state === "away" && clock > back && !loud) {
				become("comes", clock);
			} else if (state === "comes" && over) {
				become("sits", clock);
				// It shakes itself once as it lands.
				pecks = false;
				shook = clock + 0.5;
			} else if (state === "leaves" && over) {
				become("away", clock);
				back = clock + AWAY;
			} else if (state === "sits" && loud) {
				become("leaves", clock);
			} else if (state === "sits" && small.due(clock)) {
				pecks = !pecks;
				shook = clock;
			}
		},
	};
}
