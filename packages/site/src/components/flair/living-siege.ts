// The city of Mannhattan Siege (#1836), an act of living-stage.ts. By night two
// searchlights stand on the roof in front and sweep the sky, windows go off and
// on, and smoke leans over the roofs. Now and then a beam catches a robot: it
// freezes, then runs. Rarely the tank rolls by, both beams lock on it, tracers
// hit and it leaves smoking. By day the lamps are parked. The pictures are
// drawn by tools/theme-art.
import {
	artOf,
	between,
	type Cell,
	lightsOf,
	motes,
	part,
	pick,
	type Range,
	repeat,
	type Spot,
	soft,
	stamp,
	stutter,
	wipe,
} from "./living-parts";
import {
	robotOf,
	type SiegeView,
	smokeOf,
	tankOf,
	tracersOf,
} from "./living-siege-cast";
import { createStage, type LivingShow, present } from "./living-stage";

type Pen = CanvasRenderingContext2D;

/** In pixels of the layers (`ON` in tools/theme-art/arts). */
const VIEWS: Readonly<Record<"banner" | "page", SiegeView>> = {
	banner: {
		big: 109,
		hero: 1022,
		lamps: [
			[328, 269],
			[1570, 269],
		],
		run: { unit: 0.87, y: 285 },
		smoke: [
			[420, 200],
			[1180, 190],
		],
		tall: 432,
		tank: { unit: 1.0525, y: 311 },
		wide: 1728,
	},
	page: {
		big: 151,
		hero: 1752,
		lamps: [
			[140, 1021],
			[1933, 1021],
		],
		run: { unit: 1.03, y: 1031 },
		smoke: [
			[240, 760],
			[1080, 700],
			[1850, 720],
		],
		tall: 1296,
		tank: { unit: 1.2772, y: 1075 },
		wide: 2073,
	},
};

const DRUM: Cell = [0, 0, 160, 160];
const YOKE: Cell = [160, 0, 160, 160];
/** A beam's picture starts at the lamp and goes to the right. */
const BEAM: Cell = [0, 0, 768, 168];

/** Seconds: when each lamp comes on, and how long both stay on the spot. */
const SNAP = [0.8, 1.5] as const;
const CROSSED = 4.2;
const SMALL: Range = [12, 20];
const BIG: Range = [45, 70];

/** The act's own pictures, by day or by night. */
export const siegeArt = (night: boolean) => {
	const path = "/themes/mannhattan-siege/";
	const mode = night ? "night" : "day";
	return {
		beam: `${path}beam.webp`,
		lamp: `${path}lamp-${mode}.webp`,
		lit: `${path}tank-${night ? "lit" : "day"}.webp`,
		robot: `${path}robot-${mode}.webp`,
		smoke: `${path}smoke-${mode}.webp`,
		tank: `${path}tank-${night ? "dim" : "day"}.webp`,
	};
};
type Art = Record<keyof ReturnType<typeof siegeArt>, HTMLImageElement>;

/** Which way it is from a lamp to its goal. */
const towards = ([fromX, fromY]: Spot, [x, y]: Spot) =>
	Math.atan2(Math.min(-1, y - fromY), x - fromX);
const far = ([fromX, fromY]: Spot, [x, y]: Spot) =>
	Math.hypot(x - fromX, y - fromY) * 1.75;

/** The middle and the size of a beam that starts at a place. */
const reach = (x: number, y: number, turn: number, long: number) => ({
	wide: long,
	x: x + (Math.cos(turn) * long) / 2,
	y: y + (Math.sin(turn) * long) / 2,
});

/** One searchlight: it sweeps by itself until something has to be lit. */
function lampOf(at: Spot, number: number, view: SiegeView) {
	const [x, y] = at;
	const side = number === 0 ? 1 : -1;
	const free = view.tall * 1.9;
	let angle = -Math.PI / 2;
	let long = free;
	let onIt = 0;
	const sweep = (clock: number) =>
		-Math.PI / 2 +
		side * (0.42 + 0.5 * Math.sin(clock * (0.31 - number * 0.09) + number * 2));
	return {
		draw: (pen: Pen, clock: number, art: Art, night: boolean) => {
			const parked = -Math.PI / 2 - side * 0.35;
			const turn = night ? angle : parked;
			const on = night ? stutter(clock - (SNAP[number] ?? 0)) : 0;
			stamp(pen, art.beam, BEAM, {
				alpha: on * (0.85 + 0.03 * Math.sin(clock * 11 + number)),
				turn,
				...reach(x, y, turn, long),
			});
			const wide = view.big;
			stamp(pen, art.lamp, DRUM, { turn: turn + Math.PI / 2, wide, x, y });
			stamp(pen, art.lamp, YOKE, { wide, x, y });
		},
		/** How well it is on its goal. */
		lock: () => onIt,
		move: (dt: number, clock: number, goal?: Spot) => {
			const want = goal ? towards(at, goal) : sweep(clock);
			const ease = 1 - Math.exp(-(goal ? 4.5 : 1.3) * dt);
			angle += (want - angle) * ease;
			long += ((goal ? far(at, goal) : free) - long) * ease;
			const close = goal ? part(1.4 - Math.abs(want - angle) * 9) : 0;
			onIt += (close - onIt) * (1 - Math.exp(-7 * dt));
		},
		start: (goal: Spot) => {
			angle = towards(at, goal);
			long = far(at, goal);
		},
	};
}

/** Two sets of windows that go dark and come back, slowly, one at a time. */
function windowsOf() {
	const sets = [repeat([4, 9], 3), repeat([5, 11], 6)];
	const now = [1, 1];
	const goal = [1, 1];
	return (dt: number, clock: number) => {
		for (const [i, set] of sets.entries()) {
			if (set.due(clock)) {
				goal[i] = goal[i] === 1 ? 0 : 1;
			}
			now[i] = (now[i] ?? 1) + ((goal[i] ?? 1) - (now[i] ?? 1)) * part(dt * 5);
		}
		return now;
	};
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const few = banner || stage.touch;
	const art = artOf(stage, siegeArt);
	const lights = lightsOf(root, ["lamp-a", "lamp-b", "roof-a", "near-a"]);
	const tank = tankOf(view);
	const robot = robotOf(view);
	const lamps = view.lamps.map((at, i) => lampOf(at, i, view));
	const tracers = tracersOf(view);
	const smoke = smokeOf();
	const windows = windowsOf();
	const hero: Spot = [view.hero, tank.y];
	const puffs = repeat(few ? [0.9, 1.4] : [0.5, 0.9], 0);
	const trail = repeat([0.16, 0.3], 0);
	const shots = repeat([0.07, 0.22], 0);
	const runs = repeat(SMALL, 9);
	const rolls = repeat(BIG, 20);
	const sparks = motes({
		by: () => [
			between([-0.3, 0.3]) * tank.size,
			between([0.1, 0.5]) * tank.size,
		],
		colour: "#ffd08a",
		// Only where a shot hits.
		every: [1e9, 1e9],
		from: () => target,
		life: [0.35, 0.9],
		sway: 0,
		wide: [tank.size * 0.02, tank.size * 0.07],
	});
	let target: Spot = hero;
	let blink: readonly number[] = [1, 1];

	const lit = () => {
		const on = lamps.map(
			(lamp, i) => lamp.lock() * stutter(stage.clock - (SNAP[i] ?? 0))
		);
		return part(((on[0] ?? 0) + (on[1] ?? 0)) / 2);
	};

	/** What the lamps look at: the hero spot first, then the tank, then the
	 * robot, which only the nearer one follows. */
	const aim = (dt: number) => {
		const { clock } = stage;
		const both = clock < CROSSED ? hero : tank.goal();
		const seen = robot.goal(clock);
		const near = (seen?.[0] ?? 0) < view.wide / 2 ? 0 : 1;
		for (const [i, lamp] of lamps.entries()) {
			lamp.move(dt, clock, both ?? (i === near ? seen : undefined));
		}
	};

	const underFire = () => {
		const { clock } = stage;
		if (tank.taking(clock) !== undefined && shots.due(clock)) {
			target = [
				tank.x() + between([-0.3, 0.3]) * tank.size,
				tank.y + between([-0.2, 0.16]) * tank.size,
			];
			tracers.shoot(clock, target);
			sparks.burst(clock, few ? 2 : 3);
		}
		if (tank.wrecked(clock) && trail.due(clock)) {
			smoke.add(clock, {
				by: [
					between([-0.9, -0.4]) * tank.size,
					-between([0.5, 0.9]) * tank.size,
				],
				from: [tank.x() - tank.size * 0.12, tank.y - tank.size * 0.22],
				life: between([2.4, 3.6]),
				power: 0.75,
				wide: between([0.5, 0.8]) * tank.size,
			});
		}
	};

	const begin = () => {
		const { clock } = stage;
		if (rolls.due(clock)) {
			runs.hold(clock, 45);
			tank.start();
		} else if (runs.due(clock) && !tank.busy()) {
			rolls.hold(clock, 12);
			robot.start(clock, view.hero + between([-0.05, 0.05]) * view.wide);
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const bright = night ? lit() : 0;
			lights([blink[0] ?? 1, blink[1] ?? 1, bright, bright]);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			if (night && clock < 3) {
				// The city is dark until the lamps are on.
				const dark = SNAP.map((at) => 1 - soft((clock - at) / 0.9));
				pen.globalAlpha = 0.3 * ((dark[0] ?? 0) + (dark[1] ?? 0));
				pen.fillStyle = "#040b13";
				pen.fillRect(-9, -9, view.wide + 18, view.tall + 18);
				pen.globalAlpha = 1;
			}
			smoke.draw(pen, clock, pictures.smoke);
			robot.draw(pen, clock, pictures.robot, bright * 2);
			tank.draw(pen, clock, pictures, bright);
			tracers.draw(pen, clock);
			sparks.draw(pen, clock, 1);
			for (const lamp of lamps) {
				lamp.draw(pen, clock, pictures, night);
			}
		},
		load: art.load,
		move: (dt) => {
			const { clock } = stage;
			begin();
			tank.move(dt, clock);
			robot.move(clock);
			aim(dt);
			underFire();
			blink = windows(dt, clock);
			if (puffs.due(clock)) {
				smoke.add(clock, {
					by: [
						between([0.2, 0.45]) * view.tall,
						-between([0.25, 0.5]) * view.tall,
					],
					from: pick(view.smoke),
					life: between([7, 11]),
					power: stage.night ? 0.3 : 0.4,
					wide: between([0.16, 0.3]) * view.tall,
				});
			}
			smoke.move(clock);
			tracers.move(clock);
			sparks.move(clock);
		},
		open: () => {
			for (const lamp of lamps) {
				lamp.start(hero);
			}
			if (!stage.night) {
				// By day nothing snaps on: a robot runs through at once.
				robot.start(1, view.hero);
			}
		},
		// The beams never stop, but they are slow.
		rest: () => {
			const { clock } = stage;
			return clock < CROSSED || tank.busy() || robot.busy(clock) ? 0 : 0.03;
		},
	});
}
