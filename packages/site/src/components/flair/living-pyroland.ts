// The land of sweets (#1836), an act of living-stage.ts. Bubbles rise from the
// horns of the organ, and a balloon snail drifts past. Every half minute the
// organ plays: it glows, a ribbon in five colours streams over the hills, the
// horns blow many bubbles, and the snail spins round for joy.
import {
	artOf,
	between,
	type Cell,
	lightsOf,
	motes,
	pick,
	type Range,
	repeat,
	type Spot,
	soft,
	stamp,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

interface View {
	/** The mouths of the horns, from left to right. */
	horns: readonly Spot[];
	/** How high the snail flies, and how far it goes up and down. */
	path: Spot;
	/** The ribbon's way from a horn out of the picture. */
	ribbon: readonly [Spot, Spot, Spot, Spot];
	/** The size of the layers. */
	tall: number;
	/** Pixels for one unit of the scene where the snail flies. */
	unit: number;
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		horns: [
			[861.8, 151.7],
			[864.7, 97],
			[924.1, 86.9],
			[978.1, 39.7],
			[1033.7, 86.9],
			[1093.3, 97],
			[1098, 151.7],
		],
		path: [150, 16],
		ribbon: [
			[924, 87],
			[740, -60],
			[500, 340],
			[-90, 90],
		],
		tall: 432,
		unit: 0.674,
		wide: 1728,
	},
	page: {
		horns: [
			[1032.9, 525],
			[1037.7, 437.2],
			[1132.9, 421],
			[1219.8, 344.9],
			[1308.8, 421],
			[1404.5, 437.2],
			[1411.7, 525],
		],
		path: [400, 42],
		ribbon: [
			[1133, 421],
			[880, 20],
			[500, 770],
			[-120, 250],
		],
		tall: 1296,
		unit: 1.069,
		wide: 2073,
	},
};

const BANDS = ["#ff6f61", "#ffa95e", "#ffd966", "#6fd8ac", "#58b9ec"];
/** The snail's sheet: a full turn in sixteen steps. */
const TURNS = 16;
const ACROSS = 4;
const CELL = 200;
const SNAIL_WIDE = 270;
/** Seconds for its way from one side to the other. */
const DRIFT = 46;
const BUBBLE: Cell = [0, 0, 192, 192];

/** Seconds from one song to the next, and until the first. */
const SONG = 31;
const FIRST = 4;
/** Seconds the organ plays, and the ribbon needs from end to end. */
const PLAYS = 9;
const RIBBON = 6.4;
const STEPS = 72;

/** The act's own pictures, by day or by night. */
export const pyrolandArt = (night: boolean) => ({
	bubble: "/themes/pyroland/bubble.webp",
	snail: `/themes/pyroland/snail-${night ? "night" : "day"}.webp`,
});

interface Bubble {
	born: number;
	from: Spot;
	life: number;
	/** How far it rises, and how far the wind takes it. */
	rise: number;
	turn: number;
	wide: number;
	wind: number;
}

/** A place on the ribbon's way, `at` from 0 to 1. */
function onWay([a, b, c, d]: View["ribbon"], at: number): Spot {
	const left = 1 - at;
	const mix = (i: 0 | 1) =>
		a[i] * left ** 3 +
		3 * b[i] * left ** 2 * at +
		3 * c[i] * left * at ** 2 +
		d[i] * at ** 3;
	return [mix(0), mix(1)];
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { horns, path, ribbon, tall, unit, wide } = view;
	const art = artOf(stage, pyrolandArt);
	const lights = lightsOf(root, ["lamp-a", "lamp-b"]);
	const breath = repeat([0.9, 1.7], 0.4);
	let bubbles: Bubble[] = [];
	let blown = 0;
	const sugar = motes({
		by: () => [between([-50, 90]) * unit, between([-120, -40]) * unit],
		colour: "#ffe9a8",
		every: [0.4, 0.9],
		from: () => [Math.random() * wide, between([0.3, 0.95]) * tall],
		life: [4, 7],
		sway: 8 * unit,
		wide: [4 * unit, 10 * unit] as Range,
	});

	/** Seconds since the organ began to play; less than 0 before the first. */
	const since = () =>
		stage.clock < FIRST ? stage.clock - FIRST : (stage.clock - FIRST) % SONG;

	const blow = (lively: boolean) => {
		bubbles.push({
			born: stage.clock,
			from: pick(horns),
			life: between(lively ? [3.5, 6.5] : [6, 10]),
			rise: between([170, 420]) * unit * (banner ? 0.55 : 1),
			turn: Math.random() * 6.3,
			wide: between(lively ? [16, 58] : [22, 50]) * unit,
			wind: between(lively ? [-330, 260] : [-150, 90]) * unit,
		});
	};

	const drawBubbles = (
		pen: CanvasRenderingContext2D,
		picture: HTMLImageElement
	) => {
		for (const { born, from, life, rise, turn, wide: size, wind } of bubbles) {
			const age = stage.clock - born;
			const gone = age / life;
			// It grows on the horn, and at its end it pops.
			const pop = soft((age - life + 0.16) / 0.16);
			const wobble = 0.05 * Math.sin(age * 3.1 + turn);
			stamp(pen, picture, BUBBLE, {
				alpha: (stage.night ? 0.85 : 0.95) * (1 - pop),
				flat: 1 + wobble,
				turn: 0.2 * Math.sin(age * 0.8 + turn),
				wide: size * soft(age / 0.7) * (1 + pop * 0.45),
				x:
					from[0] +
					wind * gone ** 1.4 +
					Math.sin(age * 1.3 + turn) * 11 * unit * gone,
				y: from[1] - rise * gone ** 0.85,
			});
		}
	};

	const drawSnail = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		age: number
	) => {
		const { clock } = stage;
		// It starts well inside the picture, so the first look finds it.
		const across = (clock / DRIFT + 0.27) % 1;
		const joy = age < 0 ? 0 : soft((age - 2.2) / 3.4);
		const step = Math.round(joy * TURNS * 2) % TURNS;
		const hop = age < 0 ? 0 : swell(age - 2, 4, 1.4);
		stamp(
			pen,
			sheet,
			[(step % ACROSS) * CELL, Math.floor(step / ACROSS) * CELL, CELL, CELL],
			{
				turn: 0.07 * Math.sin(clock * 0.9),
				wide: SNAIL_WIDE * unit,
				x: (across * 1.24 - 0.12) * wide,
				y: path[0] + Math.sin(clock * 0.63) * path[1] - hop * 26 * unit,
			}
		);
	};

	const drawRibbon = (pen: CanvasRenderingContext2D, age: number) => {
		if (age < 0 || age > RIBBON) {
			return;
		}
		const head = soft(age / (RIBBON * 0.62));
		const tail = soft((age - RIBBON * 0.4) / (RIBBON * 0.6));
		const thick = 15 * unit;
		const line: { side: Spot; spot: Spot; wide: number }[] = [];
		for (let i = 0; i <= STEPS; i += 1) {
			const share = i / STEPS;
			const at = tail + (head - tail) * share;
			const [x, y] = onWay(ribbon, at);
			const [nextX, nextY] = onWay(ribbon, at + 0.004);
			const long = Math.hypot(nextX - x, nextY - y) || 1;
			const wave = Math.sin(at * 13 - age * 3.4) * 17 * unit * soft(at * 4);
			const side: Spot = [(nextY - y) / long, (x - nextX) / long];
			line.push({
				side,
				spot: [x + side[0] * wave, y + side[1] * wave],
				// Thin at the horn and at both of its ends.
				wide: thick * soft(share * 5) * soft((1 - share) * 7) * soft(at * 6),
			});
		}
		pen.save();
		pen.globalAlpha = stage.night ? 0.85 : 0.92;
		for (const [band, colour] of BANDS.entries()) {
			pen.beginPath();
			for (const [edge, rows] of [line, line.toReversed()].entries()) {
				for (const { side, spot, wide: size } of rows) {
					// Each band lies a little over the next, so no gap shows.
					const off = (band + edge * 1.06 - 2.5) * size;
					pen.lineTo(spot[0] + side[0] * off, spot[1] + side[1] * off);
				}
			}
			pen.fillStyle = colour;
			pen.fill();
		}
		pen.restore();
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const age = since();
			const song = age < 0 ? 0 : swell(age, PLAYS, 1.1, 3);
			lights([
				0.82 + 0.1 * Math.sin(clock * 0.8) + song * 0.08,
				0.42 +
					0.06 * Math.sin(clock * 1.1) +
					song * (0.46 + 0.06 * Math.sin(age * 5.2)),
			]);
			const pictures = art.now();
			const pen = wipe(stage, tall);
			if (!(pen && pictures)) {
				return;
			}
			drawRibbon(pen, age - 0.5);
			drawSnail(pen, pictures.snail, age);
			drawBubbles(pen, pictures.bubble);
			if (night) {
				sugar.draw(pen, clock, 0.6);
			}
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			const age = since();
			if (breath.due(clock)) {
				blow(false);
			}
			if (age > 0.9 && age < 5.6 && clock - blown > 0.17) {
				blown = clock;
				blow(true);
			}
			bubbles = bubbles.filter(({ born, life }) => clock - born < life);
			sugar.move(clock);
		},
		open: () => undefined,
		// The snail is always on its way, so there is no moment to rest in.
		rest: () => 0,
	});
}
