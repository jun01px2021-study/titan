// The Engineer's workshop (#1836), an act of living-stage.ts. By day low sun
// falls through the barn door and clouds pass over it; by night warm lamps
// hang over the bench. Now and then the sentry gun wakes: it beeps, unfolds to
// level 3, looks around the barn with its light, and folds asleep again; the
// small one on the cable drum answers. The pictures are drawn by
// tools/theme-art.
import {
	artOf,
	between,
	DOT,
	dotOf,
	lightsOf,
	motes,
	part,
	repeat,
	type Spot,
	soft,
	stamp,
	stutter,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** From the pixels of a cell to those of the layers, as `setTransform`. */
type Placed = readonly [
	a: number,
	b: number,
	c: number,
	d: number,
	e: number,
	f: number,
];

interface WorkshopView {
	/** The camera: pixels for one unit at one unit, and which way it looks. */
	lens: number;
	pitch: number;
	/** The large sentry and the small one: `carried` in tools/theme-art. */
	placed: readonly [large: Placed, small: Placed];
	tall: number;
	wide: number;
	yaw: number;
}

const VIEWS: Readonly<Record<"banner" | "page", WorkshopView>> = {
	banner: {
		lens: 1101.2,
		pitch: 3.5,
		placed: [
			[0.998, 0.0544, -0.0203, 0.9027, 1094.4, 169.6],
			[0.38, -0.0034, 0.0025, 0.378, 660.8, 167.6],
		],
		tall: 432,
		wide: 1728,
		yaw: 34,
	},
	page: {
		lens: 1370.6,
		pitch: 1.5,
		placed: [
			[1.4376, 0.1071, -0.0165, 1.2013, 1519.3, 633.5],
			[0.4693, 0.0009, -0.0006, 0.4669, 976.6, 634.6],
		],
		tall: 1296,
		wide: 2073,
		yaw: 42,
	},
};

/** One cell of the sheet, and how many are in a row. */
const CELL = [308, 352] as const;
const ACROSS = 6;
/** Poses 0 to 11 wake it, then six turned to its left, six to its right. */
const AWAKE = 11;
const STEP = 8;
const STEPS = 6;

/** The barn, in units: the eye, and the sentries with their size and yaw. */
const EYE = [0, 0, 118] as const;
const GUNS = [
	{ at: [318, 78, 26], faces: 150, late: 0, size: 1, sweep: 1 },
	{ at: [404, 352, 49], faces: 177.3, late: 1.7, size: 0.72, sweep: 0.7 },
] as const;
type Gun = (typeof GUNS)[number];

/** Seconds between two wakes, and how long one takes. */
const WAIT = [5, 10] as const;
const LIFE = 11.6;
/** When it unfolds, how long that takes, and when it folds again. */
const RISE = 0.7;
const UNFOLD = 1.7;
const SLEEP = 8.2;
/** Where it looks: seconds, and degrees to its left. */
const LOOKS = [
	[2.6, 0],
	[3.7, 46],
	[4.5, 46],
	[6.2, -46],
	[6.9, -46],
	[7.9, 0],
] as const;
const BEEPS = [0.05, 0.35, 2.45, 4.1, 6.5] as const;
/** The layers of its light, and where it looks in them. */
const SCANS = [
	["scan-a", -44],
	["scan-b", 0],
	["scan-c", 44],
] as const;
const LIGHT = "#8fd0ff";

/** The act's own pictures, by day or by night. */
export const workshopArt = (night: boolean) => ({
	sentry: `/themes/engineer-workshop/sentry-${night ? "night" : "day"}.webp`,
});

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Where a place of the barn is on the layers, and how far away. */
const seen = (view: WorkshopView, x: number, y: number, z: number) => {
	const [yaw, pitch] = [rad(view.yaw), rad(view.pitch)];
	const [dx, dy, dz] = [x - EYE[0], y - EYE[1], z - EYE[2]];
	const ahead = dx * Math.cos(yaw) + dy * Math.sin(yaw);
	const far = Math.max(60, ahead * Math.cos(pitch) - dz * Math.sin(pitch));
	const up = ahead * Math.sin(pitch) + dz * Math.cos(pitch);
	const right = dx * Math.sin(yaw) - dy * Math.cos(yaw);
	return {
		unit: view.lens / far,
		x: view.wide / 2 + (right * view.lens) / far,
		y: view.tall / 2 - (up * view.lens) / far,
	};
};

/** How far it is unfolded (0 to 1), and how far its head is turned. */
const poseAt = (age: number, sweep: number) => {
	const up = part((age - RISE) / UNFOLD) - part((age - SLEEP) / UNFOLD);
	let turn = 0;
	for (const [i, [start, from]] of LOOKS.entries()) {
		const [end, to] = LOOKS[i + 1] ?? [start, from];
		if (age >= start && age < end) {
			turn = from + (to - from) * soft((age - start) / (end - start));
		}
	}
	return { turn: turn * sweep, up };
};

/** The two cells between which a pose is, and how far on it is. */
const cellsOf = ({ turn, up }: { turn: number; up: number }) => {
	const steps = Math.abs(turn) / STEP;
	const side = AWAKE + (turn < 0 ? STEPS : 0);
	const at = steps > 0 ? steps : up * AWAKE;
	const low = Math.floor(at);
	const cell = (step: number) => {
		if (steps === 0) {
			return Math.min(step, AWAKE);
		}
		return step === 0 ? AWAKE : side + Math.min(step, STEPS);
	};
	return { from: cell(low), more: at - low, to: cell(low + 1) };
};

function drawCell(
	pen: CanvasRenderingContext2D,
	sheet: HTMLImageElement,
	placed: Placed,
	cell: number,
	alpha: number
) {
	const [wide, tall] = CELL;
	pen.save();
	pen.globalAlpha = part(alpha);
	pen.transform(...placed);
	pen.drawImage(
		sheet,
		(cell % ACROSS) * wide,
		Math.floor(cell / ACROSS) * tall,
		wide,
		tall,
		0,
		0,
		wide,
		tall
	);
	pen.restore();
}

/** One pose, faded into the next. The one under it stays whole, so nothing
 * shows through. */
function drawGun(
	pen: CanvasRenderingContext2D,
	sheet: HTMLImageElement,
	placed: Placed,
	pose: { turn: number; up: number }
) {
	const { from, more, to } = cellsOf(pose);
	drawCell(pen, sheet, placed, from, more < 0.5 ? 1 : 2 - 2 * more);
	if (more > 0.01) {
		drawCell(pen, sheet, placed, to, 2 * more);
	}
}

/** Its light in the dusty air: a beam along its look, and a flare when it
 * looks at the viewer. */
function drawLight(
	pen: CanvasRenderingContext2D,
	view: WorkshopView,
	dot: HTMLCanvasElement,
	{ gun, power, turn }: { gun: Gun; power: number; turn: number }
) {
	if (power < 0.01) {
		return;
	}
	const [x, y, z] = gun.at;
	const way = rad(gun.faces + turn);
	const along = (far: number, down: number) =>
		seen(
			view,
			x + Math.cos(way) * far * gun.size,
			y + Math.sin(way) * far * gun.size,
			z + (51 - down) * gun.size
		);
	const from = along(33, 0);
	const to = along(190, 14);
	const [dx, dy] = [to.x - from.x, to.y - from.y];
	const long = Math.hypot(dx, dy);
	const [near, wide] = [from.unit * 2 * gun.size, to.unit * 34 * gun.size];
	pen.save();
	pen.globalCompositeOperation = "lighter";
	pen.translate(from.x, from.y);
	pen.rotate(Math.atan2(dy, dx));
	const beam = pen.createLinearGradient(0, 0, long, 0);
	beam.addColorStop(0, "rgb(143 208 255 / 0.5)");
	beam.addColorStop(0.4, "rgb(143 208 255 / 0.16)");
	beam.addColorStop(1, "rgb(143 208 255 / 0)");
	pen.fillStyle = beam;
	// Each one inside the last: a soft edge without a blur.
	for (const share of [1, 0.84, 0.68, 0.52, 0.36]) {
		pen.globalAlpha = part(power * 0.26);
		pen.beginPath();
		pen.moveTo(0, -near * share);
		pen.lineTo(long, -wide * share);
		pen.lineTo(long, wide * share);
		pen.lineTo(0, near * share);
		pen.fill();
	}
	pen.restore();
	const back = Math.atan2(EYE[1] - y, EYE[0] - x);
	const facing = Math.max(0, Math.cos(way - back)) ** 6;
	pen.save();
	pen.globalCompositeOperation = "lighter";
	stamp(pen, dot, DOT, {
		alpha: power * (0.5 + 0.5 * facing),
		wide: from.unit * gun.size * (18 + 64 * facing),
		x: from.x,
		y: from.y,
	});
	pen.restore();
}

/** Rings that go out from its head with each beep. */
function drawBeeps(
	pen: CanvasRenderingContext2D,
	view: WorkshopView,
	gun: Gun,
	age: number
) {
	for (const born of BEEPS) {
		const gone = (age - born) / 0.55;
		if (gone <= 0 || gone >= 1) {
			continue;
		}
		const [x, y, z] = gun.at;
		const { unit, x: left, y: top } = seen(view, x, y, z + 62 * gun.size);
		pen.save();
		pen.globalAlpha = (1 - gone) * 0.7;
		pen.strokeStyle = LIGHT;
		pen.lineWidth = Math.max(1.5, unit * 0.8 * gun.size);
		pen.beginPath();
		pen.arc(left, top, unit * gun.size * (8 + 26 * gone), -2.5, -0.64);
		pen.stroke();
		pen.restore();
	}
}

/** How much sun comes in: a cloud passes now and then. */
const sunAt = (clock: number) =>
	0.4 + 0.6 * soft(0.8 + Math.sin(clock * 0.23) + 0.4 * Math.sin(clock * 0.61));

/** How bright each layer of the sentry's light is. */
const scansAt = (turn: number, power: number) =>
	SCANS.map(([, at]) => power * soft(1 - Math.abs(turn - at) / 44));

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const few = banner || stage.touch;
	const art = artOf(stage, workshopArt);
	const lights = lightsOf(root, ["lamp-a", ...SCANS.map(([name]) => name)]);
	const next = repeat(WAIT, 1.2);
	const flicker = repeat([14, 34]);
	const dot = dotOf(LIGHT);
	/** When the sentry woke. */
	let born: number | undefined;
	let lit = 0.2;

	const dust = motes({
		by: () => [
			between([-0.05, 0.03]) * view.wide,
			between([0, 0.1]) * view.tall,
		],
		colour: "#ffe9c4",
		every: few ? [0.3, 0.5] : [0.12, 0.22],
		from: () => [
			between([0.02, 0.8]) * view.wide,
			between([0.2, 0.85]) * view.tall,
		],
		life: [6, 12],
		sway: 7,
		wide: [2.5, 6],
	});
	// Fireflies over the field before the door, by night.
	const flies = motes({
		by: () => [between([-40, 40]), between([-50, 20])],
		colour: "#ffe27a",
		every: few ? [1.2, 2] : [0.5, 1.1],
		from: (): Spot => {
			const far = between([620, 1100]);
			// Only what the door shows.
			const aside = far * between([0.12, 0.5]);
			const { x, y } = seen(view, aside, far, between([10, 70]));
			return [x, y];
		},
		life: [3, 6],
		sway: 10,
		wide: [9, 15],
	});

	const ageOf = (gun: Gun) =>
		born === undefined ? 0 : Math.max(0, stage.clock - born - gun.late);
	/** Its light goes on as it stands, and off as it folds. */
	const powerOf = (age: number) =>
		swell(age - RISE - UNFOLD * 0.7, SLEEP - RISE - UNFOLD * 0.7, 0.3, 0.5);

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const large = ageOf(GUNS[0]);
			const { turn } = poseAt(large, GUNS[0].sweep);
			const lamp = night ? 0.45 + 0.55 * stutter(clock - lit) : sunAt(clock);
			lights([lamp, ...scansAt(turn, powerOf(large))]);
			const sheet = art.now()?.sentry;
			const pen = wipe(stage, view.tall);
			if (!(pen && sheet)) {
				return;
			}
			if (night) {
				flies.draw(pen, clock, 0.9);
			}
			// The small one is the farther one.
			for (const [i, placed] of [...view.placed.entries()].reverse()) {
				const gun = GUNS[i] ?? GUNS[0];
				const age = ageOf(gun);
				const pose = poseAt(age, gun.sweep);
				drawGun(pen, sheet, placed, pose);
				drawLight(pen, view, dot, {
					gun,
					power: powerOf(age) * (night ? 1 : 0.7),
					turn: pose.turn,
				});
				drawBeeps(pen, view, gun, age);
			}
			dust.draw(pen, clock, night ? 0.22 : 0.15 + 0.6 * sunAt(clock));
		},
		load: art.load,
		move: () => {
			const { clock, night } = stage;
			dust.move(clock);
			if (night) {
				flies.move(clock);
				if (flicker.due(clock)) {
					lit = clock;
				}
			}
			if (born !== undefined && clock - born > LIFE) {
				born = undefined;
				next.hold(clock, WAIT[0]);
			}
			if (born === undefined && next.due(clock)) {
				born = clock;
			}
		},
		open: () => undefined,
		// Between two wakes only clouds and dust move, all slowly.
		rest: () => (born !== undefined || stage.night ? 0 : 0.03),
	});
}
