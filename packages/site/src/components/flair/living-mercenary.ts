// The volcano behind Mercenary Park (#1836), an act of living-stage.ts. The
// park's tram cars go up and down the cable line and gulls glide by.
// Now and then the volcano rumbles: the cars stop and sway, the gulls
// scatter, the crater glows and throws up stones and a column of smoke.
import {
	artOf,
	between,
	type Cell,
	DOT,
	lightsOf,
	part,
	pick,
	type Range,
	repeat,
	soft,
	stamp,
	stutter,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** A place in the picture, and the pixels for one unit of the scene there. */
type Place = readonly [x: number, y: number, unit: number];

interface View {
	/** The cable, from beyond the right edge to the flank of the volcano. */
	cable: readonly Place[];
	crater: Place;
	/** Where the gulls fly up from. */
	roosts: readonly Place[];
	/** The size of the layers. */
	tall: number;
	/** How fast the stones go up; the banner is too low for more. */
	throws: Range;
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		cable: [
			[1877.9, 77.7, 0.5633],
			[1499.2, 140.7, 0.3471],
			[1233.4, 183.1, 0.1885],
			[1161.6, 201.5, 0.1369],
		],
		crater: [1306.2, 64.1, 0.1031],
		roosts: [
			[503.8, 95, 0.3105],
			[1006.2, 147.1, 0.3752],
			[1288.4, 200.5, 0.3148],
			[495.2, 256.7, 0.3171],
		],
		tall: 432,
		throws: [560, 1050],
		wide: 1728,
	},
	page: {
		cable: [
			[2809.1, 377.1, 0.9848],
			[2145.6, 487.5, 0.6061],
			[1681, 561.5, 0.3288],
			[1555.6, 593.7, 0.2388],
		],
		crater: [1809.8, 353.3, 0.1803],
		roosts: [
			[407, 407.5, 0.5427],
			[1284.8, 498.7, 0.655],
			[1776.7, 591.9, 0.5491],
			[393.9, 689.9, 0.5525],
		],
		tall: 1296,
		throws: [1250, 2050],
		wide: 2073,
	},
};

/** The sheet of parts: tram cars, stones and the strokes of a gull. */
const cellOf = (at: number): Cell => [at * 150, 0, 150, 150];
const GOING_UP = cellOf(0);
const COMING_DOWN = cellOf(1);
const STONES = [cellOf(2), cellOf(3), cellOf(4)];
/** Down, up and through the middle again. */
const STROKES = [5, 6, 7, 8].map(cellOf);
const PUFF = 160;

/** A cabin's cell in units, and from the cable to the middle of the cell. */
const CABIN_WIDE = 175;
const HANGER = 0.45;
/** The two cables are this far from the middle, and hang through this much. */
const SIDE = 62;
const SAG = 46;
/** Seconds for one way, and how many cabins each cable has. */
const RIDE = 64;
const EACH = 3;

/** Seconds from one rumble to the next, and until the first. */
const EVERY = 38;
const FIRST = 5;
/** Seconds a rumble takes, and when its stones and its smoke come. */
const RUMBLE = 11.5;
const BURSTS = [1.7, 2.9, 4.6, 6.4];
const FALL = 1500;

/** The act's own pictures, by day or by night. */
export const mercenaryArt = (night: boolean) => {
	const mode = night ? "night" : "day";
	return {
		parts: `/themes/mercenary-park/parts-${mode}.webp`,
		smoke: `/themes/mercenary-park/smoke-${mode}.webp`,
	};
};

interface Stone {
	born: number;
	by: readonly [across: number, up: number];
	/** Its picture; a spark has none and is only a glow. */
	cell?: Cell;
	life: number;
	spin: number;
	wide: number;
}

interface Puff {
	born: number;
	cell: Cell;
	drift: number;
	high: number;
	life: number;
	power: number;
	turn: number;
	wide: number;
}

interface Gull {
	born: number;
	by: readonly [across: number, up: number];
	from: Place;
	life: number;
	pace: number;
	wide: number;
}

/** A soft glow that keeps its colour up to its edge: on this bright sky one
 * that fades to black would leave a dark ring. */
function emberOf(colour: string): HTMLCanvasElement {
	const ember = document.createElement("canvas");
	const [, , wide, tall] = DOT;
	ember.width = wide;
	ember.height = tall;
	const pen = ember.getContext("2d");
	if (pen) {
		const half = wide / 2;
		const light = pen.createRadialGradient(half, half, 0, half, half, half);
		light.addColorStop(0, "#fff2c8");
		light.addColorStop(0.2, colour);
		light.addColorStop(0.5, `${colour}66`);
		light.addColorStop(1, `${colour}00`);
		pen.fillStyle = light;
		pen.fillRect(...DOT);
	}
	return ember;
}

/** The place `share` of the way up a cable, as the camera sees it. */
function along(cable: readonly Place[], share: number, side: number): Place {
	const spans = cable.length - 1;
	const span = Math.min(spans - 1, Math.floor(share * spans));
	const at = share * spans - span;
	const [from, to] = [cable[span], cable[span + 1]] as [Place, Place];
	const mix = (a: number, b: number) =>
		(a / from[2]) * (1 - at) + (b / to[2]) * at;
	const unit = 1 / mix(1, 1);
	return [
		mix(from[0], to[0]) * unit + side * SIDE * unit,
		mix(from[1], to[1]) * unit + 4 * at * (1 - at) * SAG * unit,
		unit,
	];
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { cable, crater, roosts, tall, wide } = view;
	const [fireX, fireY, unit] = crater;
	const art = artOf(stage, mercenaryArt);
	const lights = lightsOf(root, ["lamp-a", "lamp-b"]);
	const ember = emberOf("#ff8a3c");
	const few = banner || stage.touch;
	const breath = repeat([1.5, 2.3], 0.2);
	const passing = repeat([6, 11], 1.5);
	const sparks = repeat([0.9, 1.8]);

	let gulls: Gull[] = [];
	let puffs: Puff[] = [];
	let stones: Stone[] = [];
	/** How far the cable went, in rides. */
	let hauled = 0;
	/** The rumble and the burst of it that came last. */
	let fired = -1;
	let smoked = 0;

	/** Seconds since the last rumble began; less than 0 before the first. */
	const since = () =>
		stage.clock < FIRST ? stage.clock - FIRST : (stage.clock - FIRST) % EVERY;
	const power = (age: number) =>
		age < 0 ? 0 : swell(age - 0.9, RUMBLE - 0.9, 1.1, 5);

	const puff = (strong: number) => {
		puffs.push({
			born: stage.clock,
			cell: [Math.floor(Math.random() * 4) * PUFF, 0, PUFF, PUFF],
			drift: between([260, 620]),
			high: between([1100, 1500]) + strong * 700,
			life: between([6.5, 8.5]),
			power: 0.3 + strong * 0.5,
			turn: between([-0.4, 0.4]),
			wide: between([420, 560]) + strong * 380,
		});
	};

	const spark = () => {
		stones.push({
			born: stage.clock + Math.random() * 0.3,
			by: [between([-420, 420]), between(view.throws) * 0.75],
			life: between([1.1, 1.9]),
			spin: 0,
			wide: between([26, 52]),
		});
	};

	const erupt = () => {
		for (let i = 0; i < (few ? 4 : 7); i += 1) {
			stones.push({
				born: stage.clock + Math.random() * 0.25,
				by: [between([-760, 760]), between(view.throws)],
				cell: pick(STONES),
				life: between([2.2, 2.9]),
				spin: between([-3, 3]),
				wide: between([85, 170]),
			});
		}
		for (let i = 0; i < (few ? 6 : 12); i += 1) {
			spark();
		}
	};

	const flyUp = (from: Place, hurried: boolean) => {
		const way = Math.random() < 0.5 ? -1 : 1;
		gulls.push({
			born: stage.clock + (hurried ? Math.random() * 0.7 : 0),
			by: [
				way * between([500, 1100]),
				hurried ? between([420, 900]) : between([60, 220]),
			],
			from,
			life: hurried ? between([4.5, 6.5]) : between([10, 14]),
			pace: hurried ? between([13, 17]) : between([6, 8]),
			wide: between([62, 84]),
		});
	};

	const drawSmoke = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement
	) => {
		for (const { born, cell, drift, high, life, ...one } of puffs) {
			const age = stage.clock - born;
			const gone = age / life;
			const rise = 1 - (1 - gone) ** 1.6;
			stamp(pen, sheet, cell, {
				alpha: swell(age, life, 0.7, life * 0.65) * one.power,
				turn: one.turn * (1 + gone),
				wide: one.wide * (0.6 + rise * 1.5) * unit,
				x: fireX + drift * gone ** 1.5 * unit,
				y: fireY - (90 + high * rise) * unit,
			});
		}
	};

	const drawStones = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement
	) => {
		for (const { born, by, cell, life, spin, wide: size } of stones) {
			const age = stage.clock - born;
			if (age < 0) {
				continue;
			}
			const placeAt = (t: number) =>
				[
					fireX + by[0] * t * unit,
					fireY - (by[1] * t - (FALL / 2) * t * t) * unit,
				] as const;
			const alpha = swell(age, life, 0.08, 0.5);
			for (const late of [0.24, 0.18, 0.12, 0.06]) {
				const [x, y] = placeAt(Math.max(0, age - late));
				stamp(pen, ember, DOT, {
					alpha: alpha * (0.95 - late * 3),
					wide: size * (2.4 - late * 4) * unit,
					x,
					y,
				});
			}
			if (!cell) {
				continue;
			}
			const [x, y] = placeAt(age);
			stamp(pen, sheet, cell, {
				alpha,
				turn: spin * age,
				wide: size * 1.5 * unit,
				x,
				y,
			});
		}
	};

	const drawCabins = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		sway: number
	) => {
		const cabins = [-1, 1].flatMap((side) =>
			Array.from({ length: EACH }, (_, nth) => {
				const gone = (hauled + (nth + (side > 0 ? 0.5 : 0)) / EACH) % 1;
				return { nth, share: side < 0 ? gone : 1 - gone, side };
			})
		);
		// The farthest first.
		cabins.sort((one, two) => two.share - one.share);
		for (const { nth, share, side } of cabins) {
			const [x, y, size] = along(cable, share, side);
			const turn =
				0.02 * Math.sin(stage.clock * 1.3 + nth * 2) +
				sway * 0.15 * Math.sin(stage.clock * 3.1 + nth);
			const down = CABIN_WIDE * HANGER * size;
			stamp(pen, sheet, side < 0 ? GOING_UP : COMING_DOWN, {
				// It goes into the stop at the upper end.
				alpha: part(share * 22) * part((1 - share) * 22),
				turn,
				wide: CABIN_WIDE * size,
				x: x - Math.sin(turn) * down,
				y: y + Math.cos(turn) * down,
			});
		}
	};

	const drawGulls = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement
	) => {
		for (const { born, by, from, life, pace, wide: size } of gulls) {
			const age = stage.clock - born;
			if (age < 0) {
				continue;
			}
			const gone = age / life;
			// A few strokes, then it glides.
			const glides = Math.sin(age * 0.9 + pace) > 0.35;
			const stroke = glides ? 1 : Math.floor(age * pace) % STROKES.length;
			stamp(pen, sheet, STROKES[stroke] as Cell, {
				alpha: swell(age, life, 0.35, 1.4),
				flat: by[0] < 0 ? -1 : 1,
				turn: -0.12 * Math.sign(by[0]) * (1 - gone),
				wide: size * 1.6 * from[2] * (1 - gone * 0.35),
				x: from[0] + by[0] * gone * from[2],
				y:
					from[1] -
					(by[1] * soft(gone * 1.2) + 14 * Math.sin(age * 1.6)) * from[2],
			});
		}
	};

	/** The bursts of this rumble whose time has come. */
	const fire = (age: number) => {
		const rumble = Math.floor((stage.clock - FIRST) / EVERY);
		for (const [nth, late] of BURSTS.entries()) {
			const id = rumble * BURSTS.length + nth;
			if (age >= late && age < RUMBLE && id > fired) {
				fired = id;
				erupt();
				if (nth === 0) {
					for (const roost of roosts) {
						flyUp(roost, true);
						flyUp(roost, true);
					}
				}
			}
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const age = since();
			const hot = power(age);
			// How bright the lava is while the volcano is calm.
			const dim = night ? 0.42 : 0.14;
			const throb = 0.9 + 0.1 * Math.sin(clock * 7.3) * Math.sin(clock * 3.7);
			lights([
				stutter(clock - 0.8),
				dim + 0.04 * Math.sin(clock * 0.9) + hot * throb * 0.6,
			]);
			const pictures = art.now();
			const pen = wipe(stage, tall);
			if (!(pen && pictures)) {
				return;
			}
			const { parts, smoke } = pictures;
			drawSmoke(pen, smoke);
			drawStones(pen, parts);
			drawCabins(pen, parts, hot);
			drawGulls(pen, parts);
		},
		load: art.load,
		move: (dt) => {
			const { clock } = stage;
			const age = since();
			// The cable line stops while the ground shakes.
			const rests = age < 0 ? 0 : swell(age, RUMBLE + 1.5, 1.4, 2.4);
			hauled = (hauled + (dt / RIDE) * (1 - rests)) % 1;
			if (age >= 0) {
				fire(age);
			}
			const hot = power(age);
			const pours = hot > 0.25 && clock - smoked > (few ? 0.42 : 0.28);
			if (pours || breath.due(clock)) {
				smoked = clock;
				puff(hot);
			}
			if (passing.due(clock) && gulls.length < 3) {
				const [, , size] = roosts[1] ?? crater;
				flyUp([between([0.05, 0.95]) * wide, tall * 0.42, size], false);
			}
			if (sparks.due(clock)) {
				spark();
			}
			gulls = gulls.filter(({ born, life }) => clock - born < life);
			puffs = puffs.filter(({ born, life }) => clock - born < life);
			stones = stones.filter(({ born, life }) => clock - born < life);
		},
		open: () => undefined,
		// The cable line never stops for long, so there is no moment to rest in.
		rest: () => 0,
	});
}
