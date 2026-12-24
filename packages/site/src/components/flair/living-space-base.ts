// The rock without air of Space Base (#1836), an act of living-stage.ts: when
// the profile opens the planet's edge catches the sun and light crosses the
// ground from right to left. Then RED's dish turns, rocks drift between the
// stars and the lamps blink out of step. Now and then a meteor lands without a
// sound. Rarely seven come down: one hits behind the ridge, the dust goes
// straight up and straight down, and the base is dark for a moment.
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

type Sized = readonly [x: number, y: number, wide: number];

interface View {
	/** Small red lamps on the masts. */
	beacons: readonly Sized[];
	/** The middle of RED's dish, and how wide its picture is. */
	dish: Sized;
	/** Where the planet's edge catches the sun. */
	edge: Spot;
	/** Where the big one comes down, behind the ridge. */
	hit: Spot;
	/** Where a small one lands on the far hills. */
	lands: readonly Spot[];
	/** Stones that float close by. */
	near: readonly Sized[];
	/** Rocks between the stars. */
	rocks: readonly Sized[];
	/** The size of the layers. */
	tall: number;
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		beacons: [
			[270, 212, 15],
			[996, 128, 15],
		],
		dish: [370.4, 201.7, 112],
		edge: [892, 188],
		hit: [640, 192],
		lands: [
			[620, 215],
			[800, 250],
			[700, 290],
			[600, 330],
		],
		near: [],
		rocks: [
			[536, 86, 21],
			[1071, 78, 28],
			[1555, 104, 45],
		],
		tall: 432,
		wide: 1728,
	},
	page: {
		beacons: [
			[48, 440, 30],
			[1583, 255, 26],
		],
		dish: [247.1, 417.4, 235.5],
		edge: [357, 281],
		hit: [190, 306],
		lands: [
			[120, 380],
			[230, 330],
			[640, 440],
			[1000, 560],
			[1250, 600],
		],
		near: [
			[95, 640, 84],
			[190, 1080, 48],
			[1850, 1130, 56],
			[2000, 700, 100],
		],
		rocks: [
			[415, 93, 62],
			[1161, 93, 62],
			[1720, 108, 46],
			[1990, 176, 33],
		],
		tall: 1296,
		wide: 2073,
	},
};

/** How far the layers shift (flair-theme-living.css), in parts of a hundred. */
const LAND = 1.7;
const HILLS = 0.8;
const SKY = 0.3;

/** The dish in all its turns, five in a row, and the rock, six in a row. */
const cellsOf = (count: number, across: number, side: number) =>
	Array.from(
		{ length: count },
		(_, i): Cell => [
			(i % across) * side,
			Math.floor(i / across) * side,
			side,
			side,
		]
	);
const DISHES = cellsOf(15, 5, 160);
const ROCKS = cellsOf(24, 6, 80);
const DUST = cellsOf(4, 4, 160);

/** The light has crossed the ground; the lamps come on after it. */
const SUNRISE = 2.3;
const SMALL = [12, 20] as const;
const BIG = [45, 70] as const;
const SHOWER = 7;
const HIT_DUST = 24;
/** Seconds the base is dark after the hit. */
const DARK = 2.1;
/** The way they all fall. */
const WAY: Spot = [-0.864, 0.503];

interface Meteor {
	born: number;
	/** It lands here: dust, and the lamps for the big one. */
	ends?: "far" | "ridge";
	life: number;
	/** How far it flies and how long its tail is. */
	long: number;
	power: number;
	tail: number;
	to: Spot;
}

interface Grain {
	born: number;
	by: number;
	cell: Cell;
	from: Spot;
	high: number;
	life: number;
	place: "far" | "ridge";
	turn: number;
	wide: number;
}

/** The act's own pictures, by day or by night. */
export function spaceBaseArt(banner: boolean) {
	const view = banner ? "banner-" : "";
	return (night: boolean) => {
		const mode = night ? "night" : "day";
		return {
			dish: `/themes/space-base/dish-${mode}.webp`,
			dust: `/themes/space-base/dust-${mode}.webp`,
			far: `/themes/space-base/${view}far-mask.webp`,
			hill: `/themes/space-base/${view}hill-mask.webp`,
			rocks: `/themes/space-base/rocks-${mode}.webp`,
		};
	};
}

/** How bright the lamps are `age` seconds after the power came back. */
export const stutter = (age: number) => {
	if (age < 0) {
		return 0;
	}
	if (age > 0.7) {
		return 1;
	}
	return age < 0.12 || (age > 0.26 && age < 0.44) ? 0.85 : 0.12;
};

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { tall, wide } = view;
	const few = banner || stage.touch;
	const art = artOf(stage, spaceBaseArt(banner));
	const lights = lightsOf(root, ["hill-a", "hill-b"]);
	const ice = dotOf("#cfe4ff");
	const red = dotOf("#ff4a3a");
	const small = repeat(SMALL, 9);
	const big = repeat(BIG, 22);
	const veil = document.createElement("canvas");
	let meteors: Meteor[] = [];
	let grains: Grain[] = [];
	/** When the big one hit, and until when the dish looks at the shower. */
	let hit = Number.NEGATIVE_INFINITY;
	let looks = 0;
	/** Which of its turns the dish shows. */
	let facing = 7;
	let moved = 0;

	/** What moves with another layer is drawn this much beside its place. */
	const beside = (shift: number): Spot => {
		const at = (name: string) => Number(root.style.getPropertyValue(name)) || 0;
		const more = (LAND - shift) / 100;
		return [at("--living-x") * more * wide, at("--living-y") * more * tall];
	};

	const fall = (to: Spot, power: number, wait: number, ends?: Meteor["ends"]) =>
		meteors.push({
			born: stage.clock + wait,
			ends,
			life: between([1.1, 1.5]),
			long: wide * 0.5,
			power,
			tail: wide * (ends === "far" ? 0.045 : 0.085) * between([0.8, 1.2]),
			to,
		});

	const shower = () => {
		looks = stage.clock + 9;
		small.hold(stage.clock, 14);
		for (let i = 0; i < SHOWER - 1; i += 1) {
			// All over the sky; they are gone behind the land before they land.
			const x = wide * (((i * 0.37 + 0.06) % 1) * 1.1 - 0.05);
			fall([x, tall * 0.42], between([0.6, 1]), i * 0.55 + between([0, 0.4]));
		}
		fall(view.hit, 1.5, 2.4, "ridge");
	};

	/** Without air dust flies like stones: up, and straight down again. */
	const dust = ([x, y]: Spot, place: Grain["place"]) => {
		const large = place === "ridge";
		const size = tall * (large ? 0.17 : 0.045);
		const count = large ? HIT_DUST / (few ? 2 : 1) : 5;
		for (let i = 0; i < count; i += 1) {
			const off = Math.random() * 2 - 1;
			grains.push({
				born: stage.clock + (large ? i * 0.03 : i * 0.05),
				by: off * size * 0.9,
				cell: pick(DUST),
				from: [x + off * size * 0.35, y],
				high: size * between([0.7, 1.9]) * (1 - Math.abs(off) * 0.5),
				life: between(large ? [6, 9] : [3, 4]),
				place,
				turn: Math.random() * 6.3,
				wide: size * between([0.55, 1]),
			});
		}
	};

	const drawMeteors = (pen: CanvasRenderingContext2D) => {
		for (const { born, life, long, power, tail, to } of meteors) {
			const age = stage.clock - born;
			if (age < 0) {
				continue;
			}
			const left = (1 - age / life) * long;
			const [x, y] = [to[0] - WAY[0] * left, to[1] - WAY[1] * left];
			const [endX, endY] = [x - WAY[0] * tail, y - WAY[1] * tail];
			const streak = pen.createLinearGradient(x, y, endX, endY);
			streak.addColorStop(0, "rgb(255 250 240 / 0.95)");
			streak.addColorStop(0.15, "rgb(207 228 255 / 0.6)");
			streak.addColorStop(1, "rgb(150 190 255 / 0)");
			pen.globalAlpha = part(power * soft(age / 0.2));
			pen.strokeStyle = streak;
			pen.lineCap = "round";
			pen.lineWidth = (tall / 430) * (0.6 + power * 0.5);
			pen.beginPath();
			pen.moveTo(x, y);
			pen.lineTo(endX, endY);
			pen.stroke();
			stamp(pen, ice, DOT, {
				alpha: power * soft(age / 0.2),
				wide: (tall / 52) * (0.6 + power * 0.5),
				x,
				y,
			});
		}
	};

	const drawDust = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		place: Grain["place"]
	) => {
		for (const one of grains) {
			const age = stage.clock - one.born;
			if (one.place !== place || age < 0) {
				continue;
			}
			const gone = age / one.life;
			stamp(pen, sheet, one.cell, {
				alpha: swell(age, one.life, 0.25, one.life * 0.45) * 0.8,
				turn: one.turn,
				wide: one.wide * (0.35 + 0.65 * Math.sqrt(gone)),
				x: one.from[0] + one.by * gone,
				y: one.from[1] - one.high * 4 * gone * (1 - gone),
			});
		}
	};

	/** A thing in all its turns: one picture fades into the next. */
	const turned = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		cells: readonly Cell[],
		at: { alpha?: number; turn?: number; wide: number; x: number; y: number },
		turnedTo: number
	) => {
		const now = Math.floor(turnedTo);
		const next = turnedTo - now;
		stamp(pen, sheet, cells[now % cells.length] as Cell, at);
		if (next > 0.03) {
			stamp(pen, sheet, cells[(now + 1) % cells.length] as Cell, {
				...at,
				alpha: (at.alpha ?? 1) * next,
			});
		}
	};

	const drawRocks = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		rocks: readonly Sized[],
		speed: number
	) => {
		const { clock } = stage;
		const alpha = soft((clock - SUNRISE) / 1.2);
		for (const [i, [x, y, size]] of rocks.entries()) {
			turned(
				pen,
				sheet,
				ROCKS,
				{
					alpha,
					turn: i * 1.9 + clock * 0.012 * (i % 2 ? 1 : -1),
					wide: size,
					x: x + Math.sin(clock * speed + i * 2) * size * 0.7,
					y: y + Math.cos(clock * speed * 0.8 + i * 3) * size * 0.4,
				},
				i * 5 + clock * 0.28
			);
		}
	};

	/** The night that leaves the ground, from the right to the left. */
	const drawVeil = (
		pen: CanvasRenderingContext2D,
		{ dish, far, hill }: Record<"dish" | "far" | "hill", HTMLImageElement>
	) => {
		const inside = veil.getContext("2d");
		const edge = 1 - soft(stage.clock / SUNRISE) * 1.35;
		const shadeOf = (on: CanvasRenderingContext2D, across: number) => {
			const shade = on.createLinearGradient(0, 0, across, 0);
			shade.addColorStop(part(edge), "rgb(1 2 5 / 0.92)");
			shade.addColorStop(part(edge + 0.3), "rgb(1 2 5 / 0)");
			return edge <= -0.3 ? "transparent" : shade;
		};
		if (!inside) {
			return;
		}
		if (veil.width !== hill.naturalWidth) {
			veil.width = hill.naturalWidth;
			veil.height = hill.naturalHeight;
		}
		inside.globalCompositeOperation = "copy";
		inside.drawImage(hill, 0, 0);
		inside.globalCompositeOperation = "source-over";
		inside.drawImage(far, 0, 0);
		inside.globalCompositeOperation = "source-in";
		inside.fillStyle = shadeOf(inside, veil.width);
		inside.fillRect(0, 0, veil.width, veil.height);
		const [x, y, size] = view.dish;
		turned(pen, dish, DISHES, { wide: size, x, y }, facing);
		pen.globalAlpha = 1;
		pen.globalCompositeOperation = "source-atop";
		pen.fillStyle = shadeOf(pen, wide);
		pen.fillRect(0, 0, wide, tall);
		pen.globalCompositeOperation = "destination-over";
		pen.drawImage(veil, 0, 0, wide, tall);
		pen.globalCompositeOperation = "source-over";
		// The planet's edge catches the sun first.
		const [byX, byY] = beside(SKY);
		const flash = swell(stage.clock, 1.8, 0.45, 1.2);
		for (const across of [0.1, 0.42]) {
			stamp(pen, ice, DOT, {
				alpha: flash * (across > 0.2 ? 0.5 : 1),
				wide: tall * across * (0.5 + flash * 0.5),
				x: view.edge[0] + byX,
				y: view.edge[1] + byY,
			});
		}
	};

	/** Takes away what is behind the land. */
	const hide = (
		pen: CanvasRenderingContext2D,
		mask: HTMLImageElement,
		[x, y]: Spot
	) => {
		pen.globalAlpha = 1;
		pen.globalCompositeOperation = "destination-out";
		pen.drawImage(mask, x, y, wide, tall);
		pen.globalCompositeOperation = "source-over";
	};

	return present(root, stage, {
		draw: () => {
			const { clock } = stage;
			const since = clock - hit;
			const power =
				since < DARK + 1
					? Math.max(since < 0.12 ? 1 : 0.04, stutter(since - DARK))
					: stutter(clock - SUNRISE);
			lights([power, power * (0.7 + 0.3 * Math.sin(clock * 1.3))]);
			const pictures = art.now();
			const pen = wipe(stage, tall);
			if (!(pen && pictures)) {
				return;
			}
			if (clock < SUNRISE) {
				drawVeil(pen, pictures);
				return;
			}
			const sky = beside(SKY);
			const hills = beside(HILLS);
			pen.translate(...sky);
			drawRocks(pen, pictures.rocks, view.rocks, 0.05);
			drawMeteors(pen);
			const flash = swell(since, 1.3, 0.08, 1.2);
			for (const across of [0.35, 1.3]) {
				stamp(pen, ice, DOT, {
					alpha: flash * (across > 1 ? 0.55 : 1),
					wide: tall * across,
					x: view.hit[0],
					y: view.hit[1],
				});
			}
			drawDust(pen, pictures.dust, "ridge");
			pen.translate(-sky[0], -sky[1]);
			hide(pen, pictures.far, hills);
			pen.translate(...hills);
			drawDust(pen, pictures.dust, "far");
			pen.translate(-hills[0], -hills[1]);
			hide(pen, pictures.hill, [0, 0]);
			const [x, y, size] = view.dish;
			turned(pen, pictures.dish, DISHES, { wide: size, x, y }, facing);
			for (const [i, [left, top, lamp]] of view.beacons.entries()) {
				// Each has its own time, so they are never on together.
				const beat = (clock / (2.3 + i * 0.37) + i * 0.29) % 1;
				stamp(pen, red, DOT, {
					alpha: swell(beat, 0.34, 0.06, 0.2) * power,
					wide: lamp,
					x: left,
					y: top,
				});
			}
			drawRocks(pen, pictures.rocks, view.near, 0.11);
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			if (big.due(clock)) {
				shower();
			}
			if (small.due(clock)) {
				fall(pick(view.lands), 0.55, 0, "far");
			}
			for (const { born, ends, life, to } of meteors) {
				if (ends && clock - born >= life) {
					dust(to, ends);
					hit = ends === "ridge" ? clock : hit;
				}
			}
			meteors = meteors.filter(({ born, life }) => clock - born < life);
			grains = grains.filter(({ born, life }) => clock - born < life);
			// The dish sweeps, or turns to where the meteors come from.
			const aim =
				clock < looks ? 1 : 7 - 6.9 * Math.cos((clock * Math.PI) / 11);
			// The clock goes on while the scene naps, `dt` does not.
			const step = (clock - moved) * 2.4;
			moved = clock;
			facing += Math.max(-step, Math.min(step, aim - facing));
		},
		open: () => undefined,
		// Rocks and dish are slow: some pictures each second are enough.
		rest: () =>
			stage.clock < SUNRISE + 1 || meteors.length > 0 || stage.clock - hit < 4
				? 0
				: 0.04,
	});
}
