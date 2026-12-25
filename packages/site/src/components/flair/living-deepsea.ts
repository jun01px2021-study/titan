// The lab on the sea floor of Deep Sea Lab (#1836), an act of living-stage.ts.
// Fish swim round the domes, a submarine patrols, plants sway. Then something
// very large comes: first a dark shape far off, then the megalodon close
// behind the glass. BLU's lamps light its head and fail, then RED's light its
// eye and fail too, and only the alarm is left until it is gone.
import {
	bubbles,
	cameraOf,
	drawable,
	type Place,
	VIEWS,
} from "./living-deepsea-water";
import {
	artOf,
	between,
	type Cell,
	DOT,
	dotOf,
	lightsOf,
	motes,
	part,
	pick,
	type Range,
	soft,
	stamp,
	stutter,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** The megalodon on its picture: its size there, and in units of the scene. */
const GIANT = { tall: 720, wide: 1590 };
const GIANT_WIDE = 1060;
/** Where its eye is: parts of the picture's width and height. */
const EYE = [0.846, 0.437] as const;
/** How many strips it bends in, and the pixels of its own canvas. */
const STRIPS = 36;
const SKIN = 1200;
/** The canvas with the dark round the lamps is this much smaller. */
const COARSE = 8;

/** The small animals: 176 by 110 units each, six in a row. */
const LIFE = 176;
const cellOf = (at: number): Cell => [
	(at % 6) * 264,
	Math.floor(at / 6) * 165,
	264,
	165,
];
const SUB: Cell = [0, 0, 480, 220];
const BUBBLE: Cell = [0, 0, 64, 64];

/** Seconds from one visit to the next, and until the first. */
const VISITS = 50;
const FIRST = 3.5;
/** The far pass, and the one behind the glass: from when, how long. */
const FAR = [0, 9] as const;
const CLOSE = [9, 17] as const;
/** When the lamps of each side fail, and when they come back. */
const BLU_OUT = [15.6, 27.6] as const;
const RED_OUT = [19.4, 26.6] as const;

/** What swims round the lab: first cell, how many, circle, speed, size. */
const SCHOOLS = [
	{ cells: 4, fast: 3, first: 0, from: 0.4, size: 4.2, speed: 0.1, up: 900 },
	{ cells: 4, fast: 3, first: 0, from: 2.7, size: 3.4, speed: 0.13, up: 250 },
	{ cells: 4, fast: 3, first: 0, from: 4.6, size: 3.8, speed: -0.09, up: 1500 },
	{
		cells: 2,
		fast: 0.5,
		first: 4,
		from: 5.6,
		size: 3.2,
		speed: 0.07,
		up: 1150,
	},
	{ cells: 6, fast: 6, first: 6, from: 1.6, size: 2.6, speed: -0.12, up: 1900 },
	{ cells: 6, fast: 6, first: 6, from: 1.8, size: 2.2, speed: -0.12, up: 1700 },
] as const;

/** Plants: sheet, which one, its foot, its width in units. */
const PLANTS = [
	["kelp", 0, [-3350, 1700, -320], 420],
	["kelp", 2, [3050, 1500, -436], 440],
	["kelp", 1, [-2900, 2300, -407], 330],
	["kelp", 0, [2700, 2300, -434], 340],
	["kelp", 1, [1650, 2500, -556], 260],
	["grass", 1, [-640, 2700, -409], 460],
	["grass", 1, [760, 2900, -513], 560],
	["grass", 0, [2050, 3000, -527], 640],
	["grass", 0, [-1750, 3150, -510], 620],
] as const;
const PLANT_CELLS = {
	grass: { across: 345, rows: 5, tall: 225 },
	kelp: { across: 170, rows: 10, tall: 460 },
} as const;

/** Where bubbles come from. */
const VENTS: readonly Place[] = [
	[-2500, 2500, -330],
	[-560, 2900, -420],
	[1080, 2300, -330],
	[2500, 1700, -330],
	[-1150, 2600, 60],
];

/** The act's own pictures, by day or by night. */
export const deepSeaArt = (night: boolean) => {
	const mode = night ? "night" : "day";
	return {
		bubble: "/themes/deep-sea-lab/bubble.webp",
		giant: `/themes/deep-sea-lab/giant-${mode}.webp`,
		grass: `/themes/deep-sea-lab/grass-${mode}.webp`,
		kelp: `/themes/deep-sea-lab/kelp-${mode}.webp`,
		life: `/themes/deep-sea-lab/life-${mode}.webp`,
		sub: `/themes/deep-sea-lab/sub-${mode}.webp`,
	};
};

/** Lamps that flicker and fail, and come back the same way. */
const power = (age: number, [out, back]: Range) =>
	Math.max(stutter(out - age), stutter(age - back));

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = banner ? "banner" : "page";
	const { tall, wide } = VIEWS[view];
	const see = cameraOf(view);
	const art = artOf(stage, (night) => ({
		...deepSeaArt(night),
		// What stands before the open water, to swim behind it.
		hill: `/themes/deep-sea-lab/${banner ? "banner-" : ""}hill-${night ? "night" : "day"}.webp`,
	}));
	const lights = lightsOf(root, ["lamp-a", "lamp-b", "flash-1"]);
	const white = dotOf("#ffffff");
	const beam = dotOf("#eafff6");
	const skin = drawable(SKIN, Math.round((SKIN * GIANT.tall) / GIANT.wide));
	const gloom = drawable(Math.round(wide / COARSE), Math.round(tall / COARSE));
	const air = bubbles(46);
	const lab = VIEWS.page.sharp / 5000;
	const plankton = motes({
		by: () => [between([-90, 90]) * lab, between([-60, 40]) * lab],
		colour: "#d8fbff",
		every: banner || stage.touch ? [0.35, 0.7] : [0.16, 0.36],
		from: () => [Math.random() * wide, between([0.05, 0.95]) * tall],
		life: [6, 11],
		sway: 7,
		wide: banner ? [3, 6] : [4, 10],
	});
	let breath = 0;
	let wake = 0;

	/** Seconds since the visit began; less than 0 before the first. */
	const since = () =>
		stage.clock < FIRST ? stage.clock - FIRST : (stage.clock - FIRST) % VISITS;

	/** Where the megalodon is on a pass, `gone` from 0 to 1 of the way. */
	const swims = (gone: number, near: number, size: number, way: 1 | -1) => {
		const [far, close] = banner ? [3400, 1900] : [5000, 2250];
		const { unit, y } = see([0, near, near < -6000 ? far : close]);
		const long = GIANT_WIDE * size * unit;
		const from = -0.55 * long;
		const x = from + (wide - 2 * from) * (way > 0 ? gone : 1 - gone);
		return { long, way, x, y: y + Math.sin(gone * 5) * 0.05 * long };
	};

	/** Everything dark but where the lamps reach: [red, blu]. */
	const drawGloom = (levels: readonly [number, number], thick: number) => {
		const { canvas, pen } = gloom;
		if (!pen) {
			return;
		}
		pen.globalCompositeOperation = "copy";
		pen.globalAlpha = thick;
		pen.fillStyle = stage.night ? "#031019" : "#2b8794";
		pen.fillRect(0, 0, canvas.width, canvas.height);
		pen.globalCompositeOperation = "destination-out";
		const pools = [
			[levels[0], see([-1500, 0, 500]), 6800],
			[levels[0], see([-250, 0, 700]), 3200],
			[levels[1], see([1560, 0, 700]), 7200],
		] as const;
		for (const [level, { unit, x, y }, size] of pools) {
			stamp(pen, white, DOT, {
				alpha: level,
				wide: (size * unit) / COARSE,
				x: x / COARSE,
				y: y / COARSE,
			});
		}
		pen.globalCompositeOperation = "source-over";
	};

	/** The megalodon: it bends from its tail on, dark outside of the light. */
	const drawGiant = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		at: ReturnType<typeof swims>,
		alpha: number
	) => {
		const { canvas, pen: ink } = skin;
		if (!ink || alpha < 0.01) {
			return;
		}
		const high = (at.long * GIANT.tall) / GIANT.wide;
		const left = at.x - at.long / 2;
		const beat = stage.clock * 1.9;
		const bend = (along: number) =>
			along + 0.055 * (1 - along) ** 2 * Math.sin(beat + along * 2.4);
		ink.setTransform(1, 0, 0, 1, 0, 0);
		ink.globalAlpha = 1;
		ink.clearRect(0, 0, canvas.width, canvas.height);
		if (at.way < 0) {
			ink.setTransform(-1, 0, 0, 1, canvas.width, 0);
		}
		const [step, inner] = [1 / STRIPS, canvas.width * 0.94];
		for (let i = 0; i < STRIPS; i += 1) {
			const [from, to] = [bend(i * step), bend((i + 1) * step)];
			const lift = 0.018 * (1.15 - i * step) * Math.sin(beat - i * step * 3.4);
			ink.drawImage(
				sheet,
				i * step * sheet.width,
				0,
				step * sheet.width,
				sheet.height,
				from * inner + canvas.width * 0.03,
				(0.03 + lift) * canvas.height,
				(to - from) * inner + 1,
				canvas.height * 0.94
			);
		}
		ink.setTransform(1, 0, 0, 1, 0, 0);
		ink.globalCompositeOperation = "source-atop";
		const share = canvas.width / at.long;
		ink.drawImage(
			gloom.canvas,
			-left * share,
			-(at.y - high / 2) * share,
			wide * share,
			tall * share
		);
		ink.globalCompositeOperation = "source-over";
		pen.globalAlpha = alpha;
		pen.drawImage(canvas, left, at.y - high / 2, at.long, high);
		pen.globalAlpha = 1;
	};

	/** The visit: the far shape, then the close one with light in its eye. */
	const drawVisit = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		age: number,
		lit: readonly [number, number]
	) => {
		const far = (age - FAR[0]) / FAR[1];
		if (far > 0 && far < 1) {
			drawGloom([0, 0], stage.night ? 0.96 : 0.86);
			const shape = swims(far, -12_000, 6, 1);
			drawGiant(pen, sheet, shape, stage.night ? 0.6 : 0.42);
		}
		const close = (age - CLOSE[0]) / CLOSE[1];
		if (close <= 0 || close >= 1) {
			return;
		}
		const at = swims(close, -4000, 8.4, -1);
		drawGloom(lit, stage.night ? 0.93 : 0.55);
		drawGiant(pen, sheet, at, stage.night ? 1 : 0.9);
		const eyes = {
			x: at.x - (EYE[0] - 0.5) * 0.94 * at.long,
			y: at.y + ((EYE[1] - 0.5) * 0.94 * at.long * GIANT.tall) / GIANT.wide,
		};
		// Light in its eye, brightest over the lamps, never quite gone.
		stamp(pen, white, DOT, {
			alpha: stage.night ? 0.35 + 0.5 * Math.max(...lit) : 0.4,
			wide: at.long * 0.02,
			...eyes,
		});
	};

	/** Fish, rays and dolphins on their way round the lab. */
	const drawLife = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		fear: number,
		behind: boolean
	) => {
		for (const [i, school] of SCHOOLS.entries()) {
			// Dolphins only come by day.
			if (school.first === 6 && stage.night) {
				continue;
			}
			const turn = school.from + stage.clock * school.speed;
			const near = 300 + 2500 * Math.sin(turn);
			if (near < 0 !== behind) {
				continue;
			}
			const right = (3700 + fear * 1500) * Math.cos(turn);
			const ahead = -Math.sin(turn) * Math.sign(school.speed);
			const rise = Math.sin(stage.clock * 0.5 + i * 2) * 120;
			const { unit, x, y } = see([right, near, school.up + rise]);
			const frame = Math.floor(stage.clock * school.fast + i) % school.cells;
			stamp(pen, sheet, cellOf(school.first + frame), {
				alpha: (1 - fear) * (behind ? 0.6 : 0.92),
				// Seen from the front it turns, and never gets too thin.
				flat: Math.sign(ahead) * Math.max(0.35, soft(Math.abs(ahead) * 1.5)),
				wide: LIFE * school.size * unit,
				x,
				y,
			});
		}
	};

	/** The submarine goes from side to side with its lamp on. */
	const drawSub = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		lamp: number
	) => {
		const turn = 2.6 + stage.clock * 0.085;
		const ahead = Math.cos(turn);
		const flat = Math.sign(ahead) * Math.max(0.3, soft(Math.abs(ahead) * 3));
		const up = 820 + Math.sin(stage.clock * 0.7) * 26;
		const { unit, x, y } = see([Math.sin(turn) * 2350, 2300, up]);
		const long = 620 * unit;
		if (stage.night) {
			stamp(pen, white, DOT, {
				alpha: 0.2 * lamp,
				flat: 3.6 * Math.abs(flat),
				turn: 0.16 * Math.sign(flat),
				wide: long * 0.75,
				x: x + flat * long * 1.35,
				y: y + long * 0.32,
			});
		}
		stamp(pen, sheet, SUB, {
			flat,
			turn: Math.sin(stage.clock * 0.6) * 0.03,
			wide: long,
			x,
			y,
		});
		stamp(pen, white, DOT, {
			alpha: 0.9 * lamp,
			wide: long * 0.16,
			x: x + flat * long * 0.36,
			y: y + long * 0.05,
		});
	};

	/** Every plant bends more the higher up, and more when the water moves. */
	const drawPlants = (
		pen: CanvasRenderingContext2D,
		sheets: Record<"grass" | "kelp", HTMLImageElement>,
		push: number
	) => {
		for (const [name, nth, foot, across] of PLANTS) {
			const { across: cell, rows, tall: high } = PLANT_CELLS[name];
			const { unit, x, y } = see(foot);
			const scale = (across * unit) / cell;
			const size = cell * scale;
			if (x < -size || x > wide + size) {
				continue;
			}
			const leans = (up: number) => {
				const wave = Math.sin(stage.clock * 0.9 + foot[0] - up * 2.6);
				return up ** 1.6 * (wave * 0.1 - push * 0.34) * high * scale;
			};
			const row = high / rows;
			for (let i = 0; i < rows; i += 1) {
				const low = leans(1 - (i + 1) / rows);
				const skew = (low - leans(1 - i / rows)) / (row * scale);
				const floor = y - (high - (i + 1) * row) * scale;
				pen.save();
				pen.transform(1, 0, skew, 1, low - skew * floor, 0);
				pen.drawImage(
					sheets[name],
					nth * cell,
					i * row,
					cell,
					row,
					x - size / 2,
					floor - row * scale,
					size,
					row * scale + 0.6
				);
				pen.restore();
			}
		}
	};

	/** Shafts of light from the surface that come and go. */
	const drawBeams = (pen: CanvasRenderingContext2D, dim: number) => {
		for (let i = 0; i < 6; i += 1) {
			const slow = stage.clock * (0.16 + i * 0.013) + i * 1.9;
			stamp(pen, beam, DOT, {
				alpha: (0.5 + 0.5 * Math.sin(slow)) * (stage.night ? 0.05 : 0.2) * dim,
				flat: 0.05 + (i % 3) * 0.022,
				turn: 0.34 - i * 0.12,
				wide: tall * 2.1,
				x: wide * (0.1 + i * 0.17 + 0.02 * Math.sin(slow * 0.7)),
				y: tall * 0.16,
			});
		}
	};

	const drawBubbles = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement
	) => {
		for (const { alpha, place, wide: size } of air.all(stage.clock)) {
			const { unit, x, y } = see(place);
			stamp(pen, sheet, BUBBLE, {
				alpha: alpha * (stage.night ? 0.62 : 0.9),
				wide: Math.max(3, size * unit),
				x,
				y,
			});
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const age = since();
			const hum = 0.95 + 0.05 * Math.sin(clock * 4.7) * Math.sin(clock * 1.9);
			const on = stutter(clock - 0.7) * hum;
			const red = on * power(age, RED_OUT);
			const blu = on * power(age, BLU_OUT);
			const alarm = swell(age - BLU_OUT[0], 12.6, 0.4, 0.8);
			const pulse = 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(age * 4.2)) ** 2;
			lights([red, blu, alarm * pulse]);
			const pictures = art.now();
			const pen = wipe(stage, tall);
			if (!(pen && pictures)) {
				return;
			}
			const { bubble, giant, grass, hill, kelp, life, sub } = pictures;
			const fear = swell(age - 4, 25, 4, 5);
			const shade = swell(age - CLOSE[0] - 1, CLOSE[1] - 2, 5, 5);
			drawBeams(pen, 1 - shade * 0.7);
			drawLife(pen, life, fear, true);
			drawVisit(pen, giant, age, [red, blu]);
			// All of that is behind the lab, and shows through its windows.
			pen.globalCompositeOperation = "destination-out";
			pen.drawImage(hill, 0, 0, wide, tall);
			pen.globalCompositeOperation = "source-over";
			drawLife(pen, life, fear, false);
			drawSub(pen, sub, power(age, [11, 30]));
			drawPlants(pen, { grass, kelp }, shade);
			drawBubbles(pen, bubble);
			plankton.draw(pen, clock, night ? 0.42 : 0.6);
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			const age = since();
			if (clock > breath) {
				breath = clock + between([0.5, 1.3]);
				air.add(clock, pick(VENTS), Math.round(between([2, 7])));
			}
			// Its wake shakes the air out of the reef.
			if (part((age - 13) / 11) % 1 > 0 && clock > wake) {
				wake = clock + 0.3;
				const right = 2900 - ((age - 13) / 11) * 5800;
				air.add(clock, [right, 1500, between([-300, 200])], 5);
			}
			air.move(clock);
			plankton.move(clock);
		},
		open: () => undefined,
		// The water never stands still, so there is no moment to rest in.
		rest: () => 0,
	});
}
