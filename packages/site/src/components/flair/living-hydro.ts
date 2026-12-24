// The storm over the dam of Hydro Thunderstorm (#1836), an act of
// living-stage.ts: when the profile opens it is dark, until one flash shows
// everything. Then the work lamp swings in the wind, water runs down the dam
// and far lightning lights a cloud from inside. Rarely a bolt finds the rod:
// the land shows as the lightning sees it, sparks go down the mast and the
// lamp is out until it stutters back. flyOf moves the rain.
//
// Every flash comes up once and goes down slowly, and no two are close
// together: at most two in any second (WCAG 2.3.1).
import {
	artOf,
	between,
	type Cell,
	DOT,
	dotOf,
	flyOf,
	lightsOf,
	motes,
	part,
	pick,
	repeat,
	type Spot,
	soft,
	stamp,
	stutter,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** A line of water on the dam: from its crest to its foot. */
type Run = readonly [x: number, y: number, toX: number, toY: number];

interface View {
	/** The way the lightning takes from the tip of the rod to the ground. */
	down: readonly Spot[];
	/** The hook of the work lamp, and how tall its picture is. */
	hook: Spot;
	lamp: number;
	/** Which way the lamp hangs in `lamp-a`: left is -1. */
	leans: -1 | 1;
	runs: readonly Run[];
	/** The size of the layers. */
	tall: number;
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		down: [
			[1058.7, 28.8],
			[1057.8, 131.1],
			[1057.1, 213.9],
			[1057.9, 276.4],
			[1057.2, 328.9],
		],
		hook: [1118.1, 156.1],
		lamp: 58.7,
		leans: -1,
		runs: [
			[168, 66, 236, 168],
			[262, 74, 322, 214],
			[318, 66, 372, 196],
			[420, 76, 448, 140],
			[596, 78, 610, 138],
			[640, 82, 652, 176],
			[694, 82, 698, 146],
		],
		tall: 432,
		wide: 1728,
	},
	page: {
		down: [
			[1827, 402.4],
			[1836.5, 613.9],
			[1847.4, 790.5],
			[1854.5, 926.9],
			[1868.8, 1042.9],
		],
		hook: [1954.6, 655],
		lamp: 137,
		leans: 1,
		runs: [
			[985, 660, 1046, 800],
			[1064, 670, 1118, 868],
			[1118, 640, 1156, 880],
			[1172, 660, 1200, 890],
			[1236, 640, 1254, 838],
			[1292, 650, 1304, 858],
			[1344, 640, 1350, 846],
			[1424, 700, 1430, 730],
		],
		tall: 1296,
		wide: 2073,
	},
};

/** The lamp's own picture, and where its bulb is under the middle. */
const LAMP: Cell = [0, 0, 96, 128];
const BULB = 40 / 128;

/** Seconds of dark before the first flash, and until the lamp comes on. */
const DARK = 0.8;
const LAMP_ON = 2.3;
/** Seconds the lamp is out after a bolt. */
const OUT = 1.7;
const FAR = [9, 16] as const;
const BIG = [30, 50] as const;
/** How far the lamp swings, in radians. */
const SWING = 0.16;

/** One flash: up at once, then slowly down over `life` seconds. */
const flash = (age: number, life: number) =>
	age < 0 ? 0 : soft(age / 0.07) * part(1 - age / life) ** 1.6;

/** The act's own picture, by day or by night. */
export const hydroArt = (night: boolean) => ({
	lamp: `/themes/hydro/lamp-${night ? "night" : "day"}.webp`,
});

/** A line of lightning: each half goes aside a little, again and again. */
function jagged(from: Spot, to: Spot, loose: number, times: number): Spot[] {
	let line = [from, to];
	for (let i = 0; i < times; i += 1) {
		line = line.flatMap((one, at): Spot[] => {
			const next = line[at + 1];
			if (!next) {
				return [one];
			}
			const off = between([-loose, loose]);
			const [x, y] = [next[0] - one[0], next[1] - one[1]];
			return [one, [one[0] + x / 2 - y * off, one[1] + y / 2 + x * off]];
		});
	}
	return line;
}

/** Some lines as one path, for the pen. */
function pathOf(lines: readonly (readonly Spot[])[]) {
	const path = new Path2D();
	for (const [first, ...rest] of lines) {
		if (!first) {
			continue;
		}
		path.moveTo(...first);
		for (const spot of rest) {
			path.lineTo(...spot);
		}
	}
	return path;
}

/** A place on the way down, `along` from 0 at its start to 1 at its end. */
function placeOn(way: readonly Spot[], along: number): Spot {
	const at = part(along) * (way.length - 1);
	const from = way[Math.min(Math.floor(at), way.length - 2)] as Spot;
	const to = way[Math.min(Math.floor(at), way.length - 2) + 1] as Spot;
	const share = at - Math.min(Math.floor(at), way.length - 2);
	return [
		from[0] + (to[0] - from[0]) * share,
		from[1] + (to[1] - from[1]) * share,
	];
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { down, hook, runs, tall, wide } = view;
	const tip = down[0] as Spot;
	/** The width of a thin line. */
	const thin = tall / 620;
	const art = artOf(stage, hydroArt);
	const lights = lightsOf(root, ["lamp-a", "lamp-b", "flash-1", "flash-2"]);
	const ice = dotOf("#a9c6ff");
	const warm = dotOf("#ffb45c");
	const far = repeat(FAR, 6.5);
	const big = repeat(BIG, 13);
	const sparks = motes({
		by: () => [between([-0.05, 0.05]) * tall, between([0.03, 0.12]) * tall],
		colour: "#cfe0ff",
		// None by themselves: they come when a bolt hits.
		every: [1e9, 1e9],
		from: () => placeOn(down, Math.random() * 0.75),
		life: [0.6, 1.5],
		sway: 0,
		wide: [tall / 130, tall / 55],
	});
	/** When the last cloud lit up, and when the last bolt hit. */
	let lit = Number.NEGATIVE_INFINITY;
	let struck = Number.NEGATIVE_INFINITY;
	let trunk = new Path2D();
	let twigs = new Path2D();
	let arcs = new Path2D();
	let arced = 0;

	const strike = () => {
		struck = stage.clock;
		far.hold(struck, 5);
		// The bolt comes down out of the clouds, from the left or the right.
		const start: Spot = [
			tip[0] + between([0.05, 0.14]) * wide * pick([-1, 1]),
			-0.06 * tall,
		];
		const line = jagged(start, tip, 0.17, 6);
		trunk = pathOf([line]);
		const branches = [0.12, 0.28, 0.42, 0.58, 0.72].map((share) => {
			const from = line[Math.floor(share * line.length)] as Spot;
			const long = (tip[1] - start[1]) * between([0.2, 0.42]) * (1.2 - share);
			const aside = long * between([0.6, 1.1]) * pick([-1, 1]);
			return jagged(from, [from[0] + aside, from[1] + long], 0.17, 4);
		});
		const ground = down
			.slice(1)
			.map((to, i) => jagged(down[i] as Spot, to, 0.08, 4));
		twigs = pathOf([...branches, ...ground]);
		sparks.burst(struck, banner || stage.touch ? 16 : 34);
	};

	/** Light around a line, then the line itself. */
	const glow = (
		pen: CanvasRenderingContext2D,
		path: Path2D,
		power: number,
		size: number
	) => {
		for (const [width, alpha, colour] of [
			[20, 0.1, "#7f9fff"],
			[8, 0.22, "#9dbcff"],
			[3, 0.6, "#cfe0ff"],
			[1.4, 1, "#fff"],
		] as const) {
			pen.globalAlpha = part(alpha * power);
			pen.strokeStyle = colour;
			pen.lineWidth = width * size;
			pen.stroke(path);
		}
	};

	const drawBolt = (pen: CanvasRenderingContext2D, since: number) => {
		const power = flash(since, 0.95);
		pen.globalCompositeOperation = "lighter";
		pen.lineCap = "round";
		pen.lineJoin = "round";
		if (power > 0.01) {
			glow(pen, trunk, power, thin * 1.5);
			glow(pen, twigs, power * 0.6, thin * 0.8);
			for (const across of [0.1, 0.4]) {
				stamp(pen, ice, DOT, {
					alpha: power * (across > 0.2 ? 0.45 : 1),
					wide: tall * across,
					x: tip[0],
					y: tip[1],
				});
			}
		}
		// What is left of it crawls down the mast.
		const gone = (since - 0.2) / 1.9;
		if (gone > 0 && gone < 1) {
			if (stage.clock - arced > 0.07) {
				arced = stage.clock;
				const from = placeOn(down, gone * 0.9 - 0.12);
				const to = placeOn(down, gone * 0.9 + 0.08);
				arcs = pathOf([jagged(from, to, 0.3, 4), jagged(from, to, 0.45, 3)]);
			}
			glow(pen, arcs, 0.8 * swell(gone, 1, 0.1, 0.3), thin * 0.7);
		}
		pen.globalCompositeOperation = "source-over";
	};

	/** Light that slides down the wall where the water runs. */
	const drawRuns = (pen: CanvasRenderingContext2D, alpha: number) => {
		pen.lineCap = "round";
		pen.lineWidth = thin * 1.3;
		pen.strokeStyle = stage.night ? "#b9d0f2" : "#f1f6ee";
		for (const [i, [x, y, toX, toY]] of runs.entries()) {
			for (const behind of [0, 0.37, 0.71]) {
				const speed = 0.3 + (i % 3) * 0.05;
				const at = (stage.clock * speed + i * 0.29 + behind) % 1;
				const end = Math.min(1, at + 0.16);
				pen.globalAlpha = alpha * swell(at, 1, 0.2, 0.3);
				pen.beginPath();
				pen.moveTo(x + (toX - x) * at, y + (toY - y) * at);
				pen.lineTo(x + (toX - x) * end, y + (toY - y) * end);
				pen.stroke();
			}
		}
	};

	const drawLamp = (
		pen: CanvasRenderingContext2D,
		picture: HTMLImageElement,
		lean: number,
		power: number
	) => {
		const high = view.lamp;
		const at = (under: number): Spot => [
			hook[0] + Math.sin(lean) * under * high,
			hook[1] + Math.cos(lean) * under * high,
		];
		const [x, y] = at(0.5);
		stamp(pen, picture, LAMP, { turn: -lean, wide: high * 0.75, x, y });
		const [bulbX, bulbY] = at(0.5 + BULB);
		// The bulb is lit in the picture: without power it is only glass.
		pen.globalAlpha = part(1 - power);
		pen.fillStyle = "#37312c";
		pen.beginPath();
		pen.arc(bulbX, bulbY, high * 0.088, 0, Math.PI * 2);
		pen.fill();
		stamp(pen, warm, DOT, {
			alpha: power * 0.75,
			wide: high * 1.5,
			x: bulbX,
			y: bulbY,
		});
	};

	return present(root, stage, {
		draw: () => {
			const { clock } = stage;
			const since = clock - struck;
			const power =
				since < OUT + 1 ? stutter(since - OUT) : stutter(clock - LAMP_ON);
			// Gusts, and the push of a bolt that hit next to it.
			const lean =
				0.085 * Math.sin(clock * 1.7) +
				0.04 * Math.sin(clock * 2.9 + 1) +
				(since < 7
					? 0.07 * swell(since, 7, 0.4, 5) * Math.sin(since * 3.1)
					: 0);
			const side = (Math.max(-1, Math.min(1, lean / SWING)) * view.leans) / 2;
			const first = flash(clock - DARK, 1.9);
			const whole = Math.max(first, flash(since, 1.8));
			lights([
				power * (0.5 + side),
				power * (0.5 - side),
				whole,
				Math.max(whole * 0.9, flash(clock - lit, 1.3) * 0.6),
			]);
			const pictures = art.now();
			const pen = wipe(stage, tall);
			if (!(pen && pictures)) {
				return;
			}
			if (clock < DARK) {
				pen.fillStyle = "rgb(2 3 6 / 0.94)";
				pen.fillRect(0, 0, wide, tall);
				return;
			}
			drawRuns(pen, (stage.night ? 0.3 : 0.42) * (1 - whole));
			drawLamp(pen, pictures.lamp, lean, power);
			drawBolt(pen, since);
			sparks.draw(pen, clock, 1);
		},
		fly: flyOf(root, stage, [0.95, 0.6]),
		load: art.load,
		move: () => {
			const { clock } = stage;
			if (big.due(clock)) {
				strike();
			}
			if (far.due(clock)) {
				lit = clock;
				big.hold(clock, 3);
			}
			sparks.move(clock);
		},
		open: () => undefined,
		// The lamp and the water are slow: some pictures each second are enough.
		rest: () => {
			const { clock } = stage;
			return clock < LAMP_ON + 1 || clock - lit < 1.4 || clock - struck < 3
				? 0
				: 0.04;
		},
	});
}
