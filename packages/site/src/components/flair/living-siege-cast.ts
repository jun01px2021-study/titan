// Who comes over the roof in Mannhattan Siege (living-siege.ts, #1836): a robot
// that runs, the tank that loses its plates, the shots at it, and the smoke.
import {
	between,
	type Cell,
	DOT,
	dotOf,
	type Spot,
	stamp,
	swell,
} from "./living-parts";

type Pen = CanvasRenderingContext2D;
type Art = Record<"lamp" | "lit" | "tank", HTMLImageElement>;

/** Something that stands or moves on the roof: how high its ground is, and how
 * many pixels one unit of the map is there. */
interface Ground {
	unit: number;
	y: number;
}

export interface SiegeView {
	/** How large a searchlight is. */
	big: number;
	/** Where the beams cross, and the tank stops. */
	hero: number;
	/** Where the two searchlights stand. */
	lamps: readonly [Spot, Spot];
	run: Ground;
	/** Where smoke comes from, far off. */
	smoke: readonly Spot[];
	tall: number;
	tank: Ground;
	wide: number;
}

/** The tank's sheet: whole to wrecked, and three places of its tread. */
const TANK_WIDE = 290;
const TANK_TALL = 210;
const TREADS = 3;
const WRECKED = 3;
/** How many pixels of its sheet one unit of the map is, where its tread meets
 * the ground, and how far it rolls for one step of the tread. */
const TANK_UNIT = 1.08;
const TANK_FOOT = 0.957;
const TREAD_STEP = 5;
/** The robot's sheet: six steps and one pose with its hands up, dim in the
 * first row and in the light in the second. */
const BOT = 100;
const STEPS = 6;
const BOT_UNIT = 1.15;
const BOT_FOOT = 0.96;
/** The plate it loses, on the sheet of the searchlights. */
const PANEL: Cell = [320, 0, 160, 160];
const PUFF = 160;
const PUFFS = 4;

/** How tall the dark patch under something is, of its width (`SHADE_FLAT` in
 * tools/theme-art/arts). */
const SHADE_FLAT = 0.16;

/** How long the tank is under fire. */
const FIRE = 6.5;
const RUN_SPEED = 250;
/** Seconds the robot stands in the light. */
const CAUGHT = 1.9;

/** The dark patch on the roof under something `wide` pixels wide. */
function shadeOf() {
	const dot = document.createElement("canvas");
	dot.width = DOT[2];
	dot.height = DOT[3];
	const ink = dot.getContext("2d");
	if (ink) {
		const dark = ink.createRadialGradient(16, 16, 0, 16, 16, 16);
		dark.addColorStop(0, "rgb(0 0 0 / 0.6)");
		dark.addColorStop(1, "transparent");
		ink.fillStyle = dark;
		ink.fillRect(...DOT);
	}
	return (pen: Pen, x: number, y: number, wide: number) =>
		stamp(pen, dot, DOT, {
			flat: 1 / SHADE_FLAT,
			wide: wide * SHADE_FLAT,
			x,
			y,
		});
}

/** Smoke that leans over with the wind and thins out. */
export function smokeOf() {
	let all: {
		born: number;
		by: Spot;
		from: Spot;
		life: number;
		power: number;
		puff: number;
		wide: number;
	}[] = [];
	return {
		add: (
			born: number,
			one: { by: Spot; from: Spot; life: number; power: number; wide: number }
		) => {
			all.push({ ...one, born, puff: Math.floor(Math.random() * PUFFS) });
		},
		draw: (pen: Pen, clock: number, sheet: HTMLImageElement) => {
			for (const { born, by, from, life, power, puff, wide } of all) {
				const age = clock - born;
				const gone = age / life;
				stamp(pen, sheet, [puff * PUFF, 0, PUFF, PUFF], {
					alpha: swell(age, life, life * 0.2, life * 0.7) * power,
					turn: puff + age * 0.1,
					wide: wide * (0.35 + 0.65 * gone),
					x: from[0] + by[0] * gone ** 1.3,
					y: from[1] + by[1] * gone,
				});
			}
		},
		move: (clock: number) => {
			all = all.filter(({ born, life }) => clock - born < life);
		},
	};
}

/** A robot runs over the roof, is caught in a beam, and runs on. */
export function robotOf({ run, wide }: SiegeView) {
	const size = (BOT * run.unit) / BOT_UNIT;
	const tall = size * (BOT_FOOT - 0.5);
	const eye = dotOf("#58c7ff");
	const shade = shadeOf();
	let start = Number.POSITIVE_INFINITY;
	let stop = wide / 2;
	const came = () => (stop + size) / RUN_SPEED;
	const age = (clock: number) => clock - start;
	const stands = (clock: number) => {
		const waited = age(clock) - came();
		return waited > 0 && waited < CAUGHT;
	};
	return {
		busy: (clock: number) => clock >= start,
		draw: (pen: Pen, clock: number, sheet: HTMLImageElement, lit: number) => {
			if (clock < start) {
				return;
			}
			const ran = age(clock) - (stands(clock) ? 0 : CAUGHT);
			const still = stands(clock);
			const before = age(clock) <= came();
			const x = still ? stop : (before ? age(clock) : ran) * RUN_SPEED - size;
			const step = still ? STEPS : Math.floor(age(clock) * 13) % STEPS;
			const y = run.y - tall;
			shade(pen, x, run.y, size * 0.6);
			for (const [row, alpha] of [1, lit].entries()) {
				stamp(pen, sheet, [step * BOT, row * BOT, BOT, BOT], {
					alpha,
					wide: size,
					x,
					y,
				});
			}
			if (still) {
				stamp(pen, eye, DOT, {
					alpha: 0.7,
					wide: size * 0.4,
					x,
					y: y - size * 0.2,
				});
			}
		},
		/** Where a beam looks for it, from just before it stops. */
		goal: (clock: number): Spot | undefined => {
			const waited = age(clock) - came();
			return waited > -0.9 && waited < CAUGHT + 0.25
				? [stop, run.y - tall]
				: undefined;
		},
		move: (clock: number) => {
			if (age(clock) > CAUGHT + (wide + size * 3) / RUN_SPEED) {
				start = Number.POSITIVE_INFINITY;
			}
		},
		start: (clock: number, at: number) => {
			start = clock;
			stop = at;
		},
	};
}

/** The tank rolls in, takes fire where the beams meet, and rolls out. */
export function tankOf({ hero, tank, wide }: SiegeView) {
	const size = (TANK_WIDE * tank.unit) / TANK_UNIT;
	const tall = (size * TANK_TALL) / TANK_WIDE;
	const middle = tank.y - tall * (TANK_FOOT - 0.5);
	const quick = wide * 0.085;
	const shade = shadeOf();
	let x = Number.POSITIVE_INFINITY;
	let speed = 0;
	/** When the first shots hit. */
	let hit = Number.POSITIVE_INFINITY;
	const fire = (clock: number) => clock - hit;
	return {
		busy: () => x < wide + size,
		draw: (pen: Pen, clock: number, art: Art, lit: number) => {
			if (x > wide + size) {
				return;
			}
			const state = Math.max(
				0,
				Math.min(WRECKED, Math.floor((fire(clock) / FIRE) * (WRECKED + 0.6)))
			);
			const row = Math.max(0, Math.floor(x / TREAD_STEP) % TREADS);
			const cell: Cell = [
				state * TANK_WIDE,
				row * TANK_TALL,
				TANK_WIDE,
				TANK_TALL,
			];
			const y = middle + Math.sin(x * 0.12) * 0.6;
			shade(pen, x, tank.y, size * 1.1);
			stamp(pen, art.tank, cell, { wide: size, x, y });
			stamp(pen, art.lit, cell, { alpha: lit, wide: size, x, y });
			// The plate that comes off, end over end, down to the roof.
			const off = fire(clock) - FIRE * 0.8;
			if (off > 0 && off < 3) {
				const down = Math.min(1, (off / 0.75) ** 2);
				stamp(pen, art.lamp, PANEL, {
					alpha: swell(off, 3, 0.02, 1),
					flat: down < 1 ? Math.cos(off * 5) : 1,
					turn: Math.min(off, 0.75) * 2.4,
					wide: size * 0.3,
					x: hero - size * (0.1 + Math.min(off, 0.75) * 0.3),
					y: middle - size * 0.12 + down * (tank.y - middle + size * 0.05),
				});
			}
		},
		goal: (): Spot | undefined =>
			x > hero - size * 1.5 && x < hero + size * 1.1 ? [x, middle] : undefined,
		move: (dt: number, clock: number) => {
			if (x > wide + size) {
				return;
			}
			if (x > hero - size * 0.12 && hit === Number.POSITIVE_INFINITY) {
				hit = clock + 0.5;
			}
			const held = x > hero - size * 0.35 && fire(clock) < FIRE;
			speed +=
				((held ? quick * 0.1 : quick) - speed) * (1 - Math.exp(-1.6 * dt));
			x += speed * dt;
		},
		size,
		start: () => {
			x = -size / 2;
			speed = quick;
			hit = Number.POSITIVE_INFINITY;
		},
		/** Seconds since the first shot, while they still come. */
		taking: (clock: number) =>
			fire(clock) > 0 && fire(clock) < FIRE ? fire(clock) : undefined,
		wrecked: (clock: number) => fire(clock) > FIRE * 0.55 && x < wide + size,
		x: () => x,
		y: middle,
	};
}

/** Shots from the streets below, short bright lines. */
export function tracersOf(view: SiegeView) {
	const FLIGHT = 0.2;
	let all: { born: number; from: Spot; to: Spot }[] = [];
	return {
		draw: (pen: Pen, clock: number) => {
			pen.lineCap = "round";
			pen.strokeStyle = "#ffe3a6";
			pen.lineWidth = view.tall * 0.005;
			for (const { born, from, to } of all) {
				const gone = (clock - born) / FLIGHT;
				const [x, y] = [to[0] - from[0], to[1] - from[1]];
				const end = Math.min(1, gone);
				const back = Math.max(0, gone - 0.3);
				pen.globalAlpha = 0.85;
				pen.beginPath();
				pen.moveTo(from[0] + x * back, from[1] + y * back);
				pen.lineTo(from[0] + x * end, from[1] + y * end);
				pen.stroke();
			}
			pen.globalAlpha = 1;
		},
		move: (clock: number) => {
			all = all.filter(({ born }) => clock - born < FLIGHT * 1.3);
		},
		shoot: (born: number, to: Spot) => {
			const side = Math.random() < 0.6 ? -1 : 1;
			const from: Spot = [
				to[0] + side * between([0.7, 1.3]) * view.tall,
				view.tall * between([1.02, 1.2]),
			];
			all.push({ born, from, to });
		},
	};
}
