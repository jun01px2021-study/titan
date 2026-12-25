// Gray Mann's Factory (#1836), an act of living-stage.ts. A belt carries robots
// past the melting pot, one stop at a time: a press puts the chest on, an arm
// welds on the arms, a hook lets the head down, and a second arm finishes it.
// Now and then the line stops, the lamps go out, and one robot lights its eyes
// and turns its head to the viewer. The pictures are drawn by tools/theme-art.
import {
	CHEST,
	type FactoryView,
	HEAD,
	lineOf,
	mixed,
	there,
} from "./living-factory-cast";
import {
	artOf,
	between,
	lightsOf,
	motes,
	repeat,
	type Spot,
	soft,
	stutter,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

type Pen = CanvasRenderingContext2D;

/** In pixels of the layers (`PLACES` in tools/theme-art/arts). */
const VIEWS: Readonly<Record<"banner" | "page", FactoryView>> = {
	banner: {
		belt: 378.7,
		first: 212.9,
		pot: [1443, 160],
		step: 325.6,
		tall: 432,
		unit: 2.86,
		wide: 1728,
	},
	page: {
		belt: 1139.2,
		first: 224,
		pot: [1664, 690],
		step: 406.2,
		tall: 1296,
		unit: 3.56,
		wide: 2073,
	},
};

/** Seconds: the belt moves, then the tools work. */
const MOVE = 1.7;
const TURN = 7;
/** All tools are up again so long after the belt stopped. */
const IDLE = 4.4;
/** When the lamps come on, and when the line starts. */
const SNAP = 0.5;
const START = 1.3;
/** How long a robot looks, and how often one does. */
const LOOK = 5.6;
const LOOKS = [45, 80] as const;

/** The stops, and when each one's work is done, from when the belt stands. */
const PRESS = 0;
const WELD = 1;
const HOOK = 2;
const FINISH = 3;
const LAST = 4;
const DONE = [1.35, 2.1, 1.9] as const;

/** The act's own pictures, by day or by night. */
export const factoryArt = (night: boolean) => {
	const path = "/themes/gray-mann-factory/";
	const mode = night ? "night" : "day";
	return {
		eyes: `${path}eyes.webp`,
		line: `${path}line-${mode}.webp`,
		slats: `${path}slats-${mode}.webp`,
		tools: `${path}tools-${mode}.webp`,
	};
};
type Art = Record<keyof ReturnType<typeof factoryArt>, HTMLImageElement>;

/** Every third robot is a Pyro. */
const kindOf = (number: number) => (((number % 3) + 3) % 3 === 1 ? 1 : 0);

/** How much of a robot is there at a stop, `age` seconds into the work. */
const builtAt = (stop: number, age: number) => {
	const done = Math.min(stop, FINISH);
	return done < FINISH && age >= (DONE[done] ?? 0) ? done + 1 : done;
};

/** Where a torch is: it comes in, goes over the seam, and leaves. */
const torchAt = (age: number, side: number, unit: number, x: number): Spot => {
	const near = there(age, 1, 3.4, 0.9);
	const seam = Math.sin(age * 2.6);
	return [
		x + side * mixed(40, 9 + 6 * seam, near) * unit,
		mixed(84, 58 - 7 * Math.cos(age * 2.6), near),
	];
};

/** The look: how bright its eyes are, which way its head is, and how bright
 * the lamps are meanwhile. */
const gaze = (age: number) => {
	const back = Math.min(age - 0.9, LOOK - 1.1 - age);
	let turn = 0;
	if (back > 0) {
		turn = back > 0.14 ? 2 : 1;
	}
	const eyes = stutter(age - 0.45) * (1 - soft((age - LOOK + 0.8) / 0.35));
	const lamps = 1 - 0.85 * swell(age, LOOK, 0.3, 0.12);
	return { eyes, lamps, turn };
};

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { belt, first, step, unit } = view;
	const few = banner || stage.touch;
	const art = artOf(stage, factoryArt);
	const lights = lightsOf(root, ["lamp-a", "lamp-b"]);
	const line = lineOf(view);
	const looks = repeat(LOOKS, 11);
	// Beside the page's cards; on a phone only the middle of the scene shows.
	const looker = stage.touch && !banner ? HOOK : LAST;
	const arc = repeat([0.05, 0.12], 0);
	let torch: Spot = [0, 0];
	const sparks = motes({
		by: () => [between([-26, 26]) * unit, between([8, 52]) * unit],
		colour: "#ffc46b",
		// Only where a tool touches a robot.
		every: [1e9, 1e9],
		from: () => torch,
		life: [0.35, 0.9],
		sway: 0,
		wide: [unit * 1, unit * 3.4],
	});
	const embers = motes({
		by: () => [
			between([-0.16, 0.05]) * view.tall,
			between([-0.5, -0.25]) * view.tall,
		],
		colour: "#ff9a45",
		every: few ? [0.5, 0.9] : [0.22, 0.45],
		from: () => [
			view.pot[0] + between([-0.11, 0.11]) * view.wide,
			view.pot[1] + between([-0.03, 0.03]) * view.tall,
		],
		life: [2.6, 4.6],
		sway: unit * 3,
		wide: [unit * 1.1, unit * 2.6],
	});
	/** The time of the line: it stands still while a robot looks. */
	let time = 0;
	let before = 0;
	let since: number | undefined;

	/** Which turn of the line it is, and how long the belt stands. */
	const now = () => {
		const turn = Math.floor(time / TURN);
		const age = time - turn * TURN;
		return { age: age - MOVE, gone: turn + soft(age / MOVE), turn };
	};
	const stopAt = (stop: number) => first + stop * step;

	const spray = (at: Spot, count: number) => {
		torch = [at[0], belt - at[1] * unit];
		sparks.burst(stage.clock, count);
	};

	const work = (was: number) => {
		const { age } = now();
		if (was < DONE[PRESS] && age >= DONE[PRESS]) {
			spray([stopAt(PRESS), 45], few ? 7 : 14);
		}
		if (age > 1 && age < 3.4 && arc.due(stage.clock)) {
			spray(torchAt(age, 1, unit, stopAt(WELD)), 1);
			spray(torchAt(age, -1, unit, stopAt(FINISH)), 1);
		}
	};

	const drawBots = (pen: Pen, pictures: Art, look: number) => {
		const { age, gone, turn } = now();
		for (let stop = LAST + 1; stop >= 0; stop -= 1) {
			// Which robot it is; it stands one stop further on each turn.
			const kind = kindOf(turn - stop);
			const x = stopAt(stop - 1 + gone - turn);
			const cell = builtAt(stop, age);
			line.shade(pen, x);
			line.bot(pen, pictures.line, {
				cell: stop === looker && cell === 3 ? 3 + look : cell,
				kind,
				x,
			});
		}
	};

	const drawTools = (pen: Pen, pictures: Art) => {
		const { age, turn } = now();
		const { line: bots, tools } = pictures;
		// The press comes down with a chest under it, and goes up without.
		const x = stopAt(PRESS);
		const down = there(age - 0.35, DONE[PRESS] - 0.35, 1.7, 1.6);
		if (age < DONE[PRESS]) {
			const up = mixed(38, 0, down);
			line.bot(pen, bots, { cell: CHEST, kind: kindOf(turn), up, x });
		}
		line.press(pen, tools, x, mixed(112, 72, down));
		// The hook lets a head down onto its neck.
		const hang = stopAt(HOOK);
		const low = there(age - 0.2, DONE[HOOK] - 0.2, 2.3, 1.7);
		if (age < DONE[HOOK]) {
			const up = mixed(26, 0, low);
			line.bot(pen, bots, {
				cell: HEAD,
				kind: kindOf(turn - HOOK),
				up,
				x: hang,
			});
		}
		line.hook(pen, tools, hang, mixed(118, 90, low));
		for (const [stop, side] of [
			[WELD, 1],
			[FINISH, -1],
		] as const) {
			const at = torchAt(age, side, unit, stopAt(stop));
			line.arm(pen, tools, stopAt(stop) + side * 36 * unit, at);
			line.weld(pen, at, there(age - 1, 0.12, 2.4, 0.12));
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const seen = gaze(since === undefined ? -1 : clock - since);
			const lamps =
				stutter(clock - SNAP) * (since === undefined ? 1 : seen.lamps);
			const fire = 0.86 + 0.08 * Math.sin(clock * 5.3) * Math.sin(clock * 2.1);
			lights([fire * soft(clock / 1.6) + 0.06, lamps]);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			embers.draw(pen, clock, night ? 1 : 0.6);
			line.belt(pen, pictures.slats, now().gone * step);
			drawBots(pen, pictures, seen.turn);
			drawTools(pen, pictures);
			// Without the lamps, what stands on the belt is dark too.
			pen.globalCompositeOperation = "source-atop";
			pen.globalAlpha = (night ? 0.5 : 0.28) * (1 - lamps);
			pen.fillStyle = "#0b0705";
			pen.fillRect(-9, -9, view.wide + 18, view.tall + 18);
			pen.globalAlpha = 1;
			pen.globalCompositeOperation = "source-over";
			sparks.draw(pen, clock, 1);
			if (since !== undefined) {
				line.eyes(pen, pictures.eyes, {
					alpha: seen.eyes,
					kind: kindOf(now().turn - looker),
					turn: seen.turn,
					x: stopAt(looker),
				});
			}
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			// By the clock, which also counts the time slept between two frames.
			const passed = clock - before;
			before = clock;
			embers.move(clock);
			sparks.move(clock);
			if (since !== undefined) {
				if (clock - since < LOOK) {
					return;
				}
				since = undefined;
			}
			const was = now().age;
			if (clock > START) {
				time += passed;
			}
			work(was);
			if (was > IDLE && looks.due(clock)) {
				since = clock;
			}
		},
		open: () => undefined,
		// Only sparks and embers move while a robot looks, and at a turn's end.
		rest: () => (since === undefined && now().age < IDLE ? 0 : 0.03),
	});
}
