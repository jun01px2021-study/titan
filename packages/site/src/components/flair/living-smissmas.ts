// The present train of Smissmas Eve (#1836), an act of living-stage.ts: when
// the profile opens the lights come on house by house, the star last. Then
// the strings fade in turn, the chimneys smoke and a present hops in the snow.
// Now and then the train crosses the trestle, behind the houses that stand
// before it, and loses a present.
import {
	artOf,
	between,
	type Cell,
	DOT,
	dotOf,
	lightsOf,
	part,
	pick,
	repeat,
	type Spot,
	soft,
	stamp,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** A place on the rails: along the map, in the layers' pixels, and how many
 * pixels one unit of the map is there (tools/theme-art/spots.py). */
interface Rail {
	along: number;
	size: number;
	x: number;
	y: number;
}

interface View {
	/** Where smoke comes out, and how wide it gets. */
	chimneys: readonly (readonly [x: number, y: number, wide: number])[];
	/** Where a present lies in the snow, and how wide it is. */
	gifts: readonly (readonly [x: number, y: number, wide: number])[];
	/** Where the present that falls off the train lands, along the map. */
	loses: number;
	rails: readonly [Rail, Rail];
	/** Which side of the train shows. */
	side: "east" | "west";
	star: Spot;
	/** The height of the layers. */
	tall: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		chimneys: [
			[160, 192, 62],
			[486, 90, 34],
		],
		gifts: [
			[942, 214, 22],
			[432, 322, 26],
		],
		loses: -2350,
		rails: [
			{ along: -3400, size: 0.796, x: 1837.7, y: 443.1 },
			{ along: 3000, size: 0.1919, x: 230.4, y: 225.3 },
		],
		side: "west",
		star: [759.6, 79],
		tall: 432,
	},
	page: {
		chimneys: [
			[305, 490, 110],
			[1953, 678, 100],
			[2037, 826, 130],
		],
		gifts: [
			[170, 1010, 54],
			[1885, 1222, 50],
		],
		loses: -200,
		rails: [
			{ along: -3400, size: 0.5767, x: 56.1, y: 470.8 },
			{ along: 3000, size: 0.5767, x: 3746.9, y: 470.8 },
		],
		side: "east",
		star: [1262.5, 134.5],
		tall: 1296,
	},
};

/** The picture of the whole train: pixels for one unit of the map, its size,
 * and what stands in its middle. */
const STRIP = { middle: -681.5, size: 0.6, tall: 200, wide: 2000 };
const SLICE = 25;
/** The middle of each car's windows and of the engine's chimney. */
const CARS = [-2050, -1500, -920, -330, 256, 740] as const;
const CHIMNEY = 850;
/** Where the engine is when it comes and when the last car has gone. */
const COMES = -3700;
const GOES = 6400;
const CROSSING = 8.5;

const GIFTS: readonly Cell[] = [
	[0, 0, 120, 120],
	[120, 0, 120, 120],
];
const PUFFS: readonly Cell[] = [0, 192, 384, 576].map(
	(x) => [x, 0, 192, 192] as const
);
/** Seconds until every light is on. */
const LIGHTS_UP = 2.2;
const SMALL = [12, 20] as const;
const BIG = [45, 70] as const;
const LIT = ["hill-a", "near-a", "hill-b", "near-b"];

interface Puff {
	born: number;
	by: Spot;
	cell: Cell;
	from: Spot;
	life: number;
	power: number;
	turn: number;
	wide: number;
}

/** The act's own pictures, by day or by night. */
export function smissmasArt(side: View["side"]) {
	return (night: boolean) => {
		const mode = night ? "night" : "day";
		return {
			cast: `/themes/smissmas-eve/cast-${mode}.webp`,
			steam: `/themes/smissmas-eve/steam-${mode}.webp`,
			train: `/themes/smissmas-eve/train-${side}-${mode}.webp`,
		};
	};
}

/** Where a place on the rails is in the picture, and how large. */
export function railAt([one, two]: View["rails"], along: number) {
	const gone = (along - one.along) / (two.along - one.along);
	const far = (1 - gone) / one.size + gone / two.size;
	const mix = (a: number, b: number) =>
		((1 - gone) * (a / one.size) + gone * (b / two.size)) / far;
	return { size: 1 / far, x: mix(one.x, two.x), y: mix(one.y, two.y) };
}

/** The lights come on from the left to the right. */
function sweepOf(root: HTMLElement) {
	const layers = LIT.flatMap((name) => [
		...root.querySelectorAll<HTMLElement>(`.theme-layer--${name}`),
	]);
	let done = false;
	return (gone: number) => {
		if (done) {
			return;
		}
		done = gone >= 1;
		const edge = gone * 112;
		const mask = done
			? ""
			: `linear-gradient(90deg, #000 ${edge - 12}%, transparent ${edge}%)`;
		for (const layer of layers) {
			layer.style.setProperty("mask-image", mask);
		}
	};
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const few = banner || stage.touch;
	const art = artOf(stage, smissmasArt(view.side));
	const lights = lightsOf(root, LIT);
	const sweep = sweepOf(root);
	const warm = dotOf("#ffb861");
	const hops = repeat(SMALL, 8);
	const trains = repeat(BIG, 18);
	const smoke = repeat(few ? [0.9, 1.3] : [0.5, 0.8], 0);
	const steam = repeat(few ? [0.12, 0.16] : [0.07, 0.1], 0);
	const ahead = view.side === "east" ? 1 : -1;
	let puffs: Puff[] = [];
	/** When the train set off, and when its present fell. */
	let left = Number.NEGATIVE_INFINITY;
	let fell = Number.NEGATIVE_INFINITY;
	let hopped = Number.NEGATIVE_INFINITY;
	let hopper = 0;

	const engine = () =>
		COMES + ((stage.clock - left) / CROSSING) * (GOES - COMES);
	const running = () => stage.clock - left < CROSSING;

	const puff = (
		from: Spot,
		wide: number,
		power: number,
		life: number,
		by: Spot
	) => {
		puffs.push({
			born: stage.clock,
			by,
			cell: pick(PUFFS),
			from,
			life,
			power,
			turn: Math.random() * 6.3,
			wide,
		});
	};

	const drawTrain = (
		pen: CanvasRenderingContext2D,
		train: HTMLImageElement
	) => {
		const shift = engine() - 942;
		const at = (x: number) =>
			railAt(
				view.rails,
				STRIP.middle + (ahead * (x - STRIP.wide / 2)) / STRIP.size + shift
			);
		pen.globalAlpha = 1;
		for (let x = 0; x < STRIP.wide; x += SLICE) {
			const [from, to] = [at(x), at(x + SLICE)];
			// Past the end of the picture, or behind the viewer.
			if (from.size <= 0 || to.size <= 0 || to.x < 0 || from.x > 2100) {
				continue;
			}
			const tall = ((from.size + to.size) / 2 / STRIP.size) * STRIP.tall;
			pen.drawImage(
				train,
				x,
				0,
				SLICE,
				STRIP.tall,
				from.x,
				(from.y + to.y) / 2 - tall / 2,
				to.x - from.x + 0.7,
				tall
			);
		}
		// Light from its windows slides over the snow below.
		for (const car of CARS) {
			const { size, x, y } = railAt(view.rails, car + shift);
			if (size > 0) {
				stamp(pen, warm, DOT, {
					alpha: stage.night ? 0.3 : 0.12,
					wide: size * 620,
					x,
					y: y + size * 190,
				});
			}
		}
	};

	/** A present that hops, or falls from the train and rolls. */
	const drawGifts = (pen: CanvasRenderingContext2D, cast: HTMLImageElement) => {
		for (const [i, [x, y, wide]] of view.gifts.entries()) {
			const age = i === hopper ? stage.clock - hopped : 9;
			const hop = age < 0.9 ? Math.abs(Math.sin((age / 0.9) * 2 * Math.PI)) : 0;
			const shake = age < 1.5 ? Math.sin(age * 26) * 0.12 * (1 - age / 1.5) : 0;
			stamp(pen, cast, GIFTS[i % 2] as Cell, {
				turn: shake,
				wide,
				x,
				y: y - hop * wide * 0.4 * (1 - part(age)),
			});
		}
		const age = stage.clock - fell;
		if (age < 9) {
			const { size, x, y } = railAt(view.rails, view.loses);
			const down = Math.min(1, age / 0.9) ** 2;
			stamp(pen, cast, GIFTS[0] as Cell, {
				alpha: swell(age, 9, 0.1, 1.5),
				turn: 2.6 * Math.min(1, age / 0.9),
				wide: size * 85,
				x: x + ahead * size * 170 * Math.min(1, age / 0.9),
				y: y + size * (-40 + 330 * down),
			});
		}
	};

	const moveTrain = (clock: number) => {
		if (trains.due(clock)) {
			left = clock;
			// The present in the snow waits until the train is gone.
			hops.hold(clock, CROSSING + 3);
		}
		if (!running()) {
			return;
		}
		const front = engine();
		if (steam.due(clock)) {
			const { size, x, y } = railAt(view.rails, front - 942 + CHIMNEY);
			if (size > 0) {
				puff([x, y - size * 120], size * 330, 0.75, between([2, 3.2]), [
					-ahead * size * between([40, 160]),
					-size * between([160, 320]),
				]);
			}
		}
		// The second car has the loose present.
		if (clock - fell > CROSSING && front - 1300 > view.loses) {
			fell = clock;
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock } = stage;
			const turn = Math.sin((clock / 5) * 2 * Math.PI);
			const shiver =
				0.94 + 0.04 * Math.sin(clock * 5.3) * Math.sin(clock * 2.1);
			lights([shiver, shiver, 0.62 + 0.38 * turn, 0.62 + 0.38 * turn]);
			sweep(soft(clock / LIGHTS_UP));
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			if (running()) {
				drawTrain(pen, pictures.train);
			}
			drawGifts(pen, pictures.cast);
			for (const one of puffs) {
				const age = clock - one.born;
				const gone = age / one.life;
				stamp(pen, pictures.steam, one.cell, {
					alpha: swell(age, one.life, 0.35, one.life * 0.7) * one.power,
					turn: one.turn + age * 0.15,
					wide: one.wide * (0.3 + 0.7 * Math.sqrt(gone)),
					x: one.from[0] + one.by[0] * gone,
					y: one.from[1] + one.by[1] * gone,
				});
			}
			// The star comes on last, with a flash.
			const flash = swell(clock - LIGHTS_UP, 1.4, 0.2, 1.1);
			stamp(pen, warm, DOT, {
				alpha: flash,
				wide: (view.tall / 5) * (0.6 + 0.4 * flash),
				x: view.star[0],
				y: view.star[1],
			});
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			moveTrain(clock);
			if (smoke.due(clock)) {
				for (const [x, y, wide] of view.chimneys) {
					puff([x, y], wide * between([0.7, 1]), 0.5, between([4, 6]), [
						wide * between([0.3, 0.8]),
						-wide * between([0.9, 1.3]),
					]);
				}
			}
			if (hops.due(clock)) {
				hopped = clock;
				hopper = (hopper + 1) % view.gifts.length;
			}
			puffs = puffs.filter(({ born, life }) => clock - born < life);
		},
		open: () => undefined,
		// Smoke and light are slow: some pictures each second are enough.
		rest: () =>
			stage.clock < 4 || running() || stage.clock - hopped < 1.6 ? 0 : 0.04,
	});
}
