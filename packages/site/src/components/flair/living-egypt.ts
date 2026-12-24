// The desert of Egypt Sandstorm (#1836), an act of living-stage.ts. The scene
// comes out of a cloud of sand. Palms lean and recover, sand snakes over the
// dunes, torches burn, low by day. A gust bends the palms and takes a leaf along.
// Rarely the wall of sand that creeps closer all the time rolls over
// everything: only the eyes of the stone jackal are left, and then it clears.
// The thin streaks near the camera are layers that flyOf moves.
import {
	artOf,
	type Cell,
	DOT,
	dotOf,
	flyOf,
	lightsOf,
	part,
	type Range,
	type Spot,
	soft,
	stamp,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** A palm: its part of the sheet is as large as its place on the picture. */
interface Palm {
	/** Where it stands on the picture. */
	at: Spot;
	/** How far its top goes in the wind, for its height. */
	bend: number;
	size: Spot;
	/** Where it starts on the sheet, before the sheet was made smaller. */
	x: number;
}

/** A torch: the foot of its flame, and how wide that is. */
type Torch = readonly [x: number, y: number, wide: number];

interface View {
	eyes: readonly Spot[];
	/** How wide one eye is. */
	glow: number;
	palms: readonly Palm[];
	/** The sheet of the palms is this wide on the picture. */
	sheet: number;
	/** Sand snakes here: where one starts, and how wide it is there. */
	snakes: readonly Torch[];
	tall: number;
	torches: readonly Torch[];
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		eyes: [
			[886, 180],
			[848, 181],
		],
		glow: 14,
		palms: [
			{ at: [495, 142], bend: 0.034, size: [239, 290], x: 0 },
			{ at: [962, 252], bend: 0.042, size: [165, 180], x: 243 },
			{ at: [1375, 178], bend: 0.036, size: [342, 254], x: 412 },
		],
		sheet: 758,
		snakes: [
			[560, 392, 250],
			[930, 412, 330],
			[1240, 380, 260],
			[720, 350, 170],
		],
		tall: 432,
		torches: [
			[1018, 413, 40],
			[1282, 425, 43],
		],
		wide: 1728,
	},
	page: {
		eyes: [
			[1865, 686],
			[1783, 695],
		],
		glow: 29,
		palms: [
			{ at: [130, 772], bend: 0.036, size: [245, 107], x: 0 },
			{ at: [0, 638], bend: 0.034, size: [322, 389], x: 249 },
		],
		sheet: 575,
		snakes: [
			[-60, 960, 460],
			[60, 1130, 620],
			[1560, 1010, 480],
			[1500, 1180, 640],
		],
		tall: 1296,
		torches: [
			[1179, 985, 37],
			[1424, 997, 39],
			[157, 1006, 79],
		],
		wide: 2073,
	},
};

/** The small pictures: eight of a flame, a leaf, two threads of sand. */
const FLAMES = Array.from({ length: 8 }, (_, i): Cell => [i * 64, 0, 64, 112]);
const LEAF: Cell = [0, 112, 112, 56];
const SNAKES: readonly Cell[] = [
	[116, 116, 192, 48],
	[314, 116, 192, 48],
];

/** The pictures of the wall are this many views wide; its front is here. */
const LONG = 1.8;
const FRONT = 0.8;
/** Where the front stands when nothing happens, and when the storm is near. */
const FAR_OFF = { banner: [0.2, 0.36], page: [0.2, 0.44] } as const;
/** So far over the right edge everything is behind it. */
const OVER = 1.32;

/** Seconds of the storm: the wall behind the columns, the one before them,
 * only the eyes, it clears, it is over. */
const NEAR = 1.6;
const ROLLS = 5.2;
const DARK = 6.4;
const CLEARS = 8.6;
const GONE = 12.5;
const OPENS = 2.4;

const GUST = 3.4;
const LEAF_LIFE = 4.2;
const SNAKE_LIFE = 5;

/** The act's own pictures, by day or by night. */
export const egyptArt = (night: boolean) => {
	const path = "/themes/egypt-sandstorm/";
	const mode = night ? "night" : "day";
	return {
		bannerFront: `${path}banner-front-${mode}.webp`,
		bannerPalms: `${path}banner-palms-${mode}.webp`,
		bits: `${path}bits.webp`,
		front: `${path}front-${mode}.webp`,
		palms: `${path}palms-${mode}.webp`,
	};
};

/** What this view needs of them. */
const artFor = (banner: boolean) => (night: boolean) => {
	const all = egyptArt(night);
	return {
		bits: all.bits,
		front: banner ? all.bannerFront : all.front,
		palms: banner ? all.bannerPalms : all.palms,
	};
};

/** How large the flames are under the sun. */
const DAY_FIRE = 0.72;

/** Chance that is the same on every visit. */
function chanceOf(seed: number) {
	let state = seed;
	return ([from, to]: Range) => {
		state = (state * 16_807) % 2_147_483_647;
		return from + ((state - 1) / 2_147_483_646) * (to - from);
	};
}

/** When the gusts come, and the storm. */
function weatherOf(chance: (range: Range) => number) {
	const STORM: Range = [45, 70];
	const WIND: Range = [12, 20];
	let storm = chance([30, 42]);
	let calm = 0;
	let gust = chance([5, 8]);
	let gusts = 0;
	return {
		/** 0 to 1: how long the wall has crept closer. */
		creep: (clock: number) => part((clock - calm) / (storm - calm)),
		gust: (clock: number) => clock - gust,
		gusts: () => gusts,
		move: (clock: number) => {
			if (clock > storm + GONE) {
				calm = clock;
				storm = clock + chance(STORM);
			}
			if (clock > gust + GUST + 1) {
				gust = clock + chance(WIND);
				gusts += 1;
				// The storm has a wind of its own.
				if (gust > storm - 5 && gust < storm + GONE) {
					gust = storm + GONE + chance([4, 9]);
				}
			}
		},
		storm: (clock: number) => clock - storm,
	};
}

/** The storm on the canvas, before the columns. On the banner
 * this and the wall behind the columns hide a quarter of the name's place. */
function createFront({ tall, wide }: View, banner: boolean) {
	const pad = document.createElement("canvas");
	pad.width = Math.round(wide / 3);
	pad.height = Math.round(tall / 3);
	const mask = document.createElement("canvas");
	mask.width = pad.width;
	mask.height = pad.height;
	const cut = mask.getContext("2d");
	if (cut && banner) {
		const right = cut.createLinearGradient(0, 0, pad.width, 0);
		right.addColorStop(0.4, "rgb(0 0 0 / 0)");
		right.addColorStop(0.54, "#000");
		const down = cut.createLinearGradient(0, 0, 0, pad.height);
		down.addColorStop(0.22, "#000");
		down.addColorStop(0.58, "rgb(0 0 0 / 0.13)");
		for (const fill of [right, down]) {
			cut.fillStyle = fill;
			cut.fillRect(0, 0, pad.width, pad.height);
		}
	}
	return (
		pen: CanvasRenderingContext2D,
		picture: HTMLImageElement,
		at: number,
		power: number
	) => {
		const ink = pad.getContext("2d");
		if (!(ink && power > 0.004)) {
			return;
		}
		ink.globalCompositeOperation = "source-over";
		ink.clearRect(0, 0, pad.width, pad.height);
		ink.drawImage(
			picture,
			(at - LONG * FRONT) * pad.width,
			0,
			LONG * pad.width,
			pad.height
		);
		if (banner) {
			ink.globalCompositeOperation = "destination-in";
			ink.drawImage(mask, 0, 0);
		}
		pen.globalAlpha = part(power);
		pen.drawImage(pad, 0, 0, wide, tall);
		pen.globalAlpha = 1;
	};
}

/** A palm in thin rows, each a little further over than the one below it. */
function drawPalm(
	pen: CanvasRenderingContext2D,
	sheet: HTMLImageElement,
	{ at: [x, y], size: [wide, tall], x: from }: Palm,
	scale: number,
	lean: number
) {
	const rows = Math.max(12, Math.round(tall / 9));
	const high = tall / rows;
	for (let row = 0; row < rows; row += 1) {
		const up = 1 - (row + 0.5) / rows;
		const over = lean * tall * up ** 1.8;
		// It gets a little lower as it leans.
		const low = Math.abs(over) * lean * 0.3 * up;
		pen.drawImage(
			sheet,
			from * scale,
			row * high * scale,
			wide * scale,
			high * scale,
			x + over,
			y + row * high + Math.abs(low),
			wide,
			high + 0.6
		);
	}
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const name = banner ? "banner" : "page";
	const view = VIEWS[name];
	const art = artOf(stage, artFor(banner));
	const lights = lightsOf(root, ["lamp-a", "snow-0", "snow-1", "storm"]);
	const wall = root.querySelector<HTMLElement>(".theme-layer--storm");
	const weather = weatherOf(chanceOf(1836));
	const drawFront = createFront(view, banner);
	const ember = dotOf("#ffb43c");
	const halo = dotOf("#ff9a2e");

	/** 0 to 1 and back while the gust goes through, first from the left. */
	const gustAt = (across: number) =>
		swell(weather.gust(stage.clock) - across * 0.7, GUST - 0.7, 0.7, 1.9);

	/** How strong the storm blows. */
	const blow = () => {
		const age = weather.storm(stage.clock);
		return Math.max(
			soft((age - NEAR) / 2.4) * soft((GONE - age) / 4),
			1 - soft(stage.clock / 5)
		);
	};

	/** The wall behind the columns: where its front is, and how thick it is. */
	const wallAt = (): Spot => {
		const { clock } = stage;
		const [away, close] = FAR_OFF[name];
		const age = weather.storm(clock);
		if (age < 0) {
			const sway = Math.sin(clock * 0.21) * 0.006;
			const at = away + (close - away) * weather.creep(clock) ** 1.4;
			// After the entrance and after a storm it builds up again.
			const since = weather.creep(clock) * 40;
			return [at + sway, soft(since / 5)];
		}
		const roll = part(age / ROLLS);
		return [
			close + (OVER - close) * roll ** 1.7,
			1 - soft((age - CLEARS + 0.4) / 2.6),
		];
	};

	/** The storm before the columns, the same way. */
	const frontAt = (): Spot => {
		const { clock } = stage;
		const age = weather.storm(clock);
		if (age < 0) {
			// The entrance: all sand, which thins.
			return [OVER + clock * 0.03, 1 - soft((clock - 0.25) / OPENS)];
		}
		const roll = part((age - NEAR) / (DARK - NEAR));
		return [
			-0.1 + (OVER + 0.1) * roll ** 1.5 + Math.max(0, age - DARK) * 0.018,
			1 - soft((age - CLEARS) / 3),
		];
	};

	const leanOf = (at: number, bend: number) => {
		const { clock } = stage;
		const calm =
			0.3 +
			0.34 * Math.sin(clock * 0.83 + at * 5) +
			0.16 * Math.sin(clock * 1.9 + at * 11);
		const wind = Math.max(gustAt(at), blow());
		const shake = wind * 0.22 * Math.sin(clock * 9 + at * 20);
		return bend * (calm * (1 - wind * 0.7) + wind * 2.6 + shake);
	};

	const drawSnakes = (
		pen: CanvasRenderingContext2D,
		bits: HTMLImageElement
	) => {
		const { clock, night } = stage;
		for (const [i, [x, y, wide]] of view.snakes.entries()) {
			const age = (clock + i * 1.37) % SNAKE_LIFE;
			const gone = age / SNAKE_LIFE;
			const wind = Math.max(gustAt(x / view.wide), blow());
			stamp(pen, bits, SNAKES[i % 2] as Cell, {
				alpha:
					swell(age, SNAKE_LIFE, 1.4) * ((night ? 0.34 : 0.62) + wind * 0.3),
				turn: 0.012 * Math.sin(age * 2),
				wide: wide * (0.8 + 0.3 * gone),
				x: x + wide * (0.2 + gone * (0.9 + wind * 0.5)),
				y: y + Math.sin(age * 1.6 + i) * view.tall * 0.006,
			});
		}
	};

	/** One leaf goes with each gust, from the first palm over the picture. */
	const drawLeaf = (pen: CanvasRenderingContext2D, bits: HTMLImageElement) => {
		const age = weather.gust(stage.clock) - 0.5;
		const palm = view.palms[weather.gusts() % view.palms.length];
		if (!palm || age < 0 || age > LEAF_LIFE) {
			return;
		}
		const gone = age / LEAF_LIFE;
		const { tall, wide } = view;
		stamp(pen, bits, LEAF, {
			alpha: swell(age, LEAF_LIFE, 0.25, 1) * (stage.night ? 0.7 : 1),
			flat: 0.35 + 0.65 * Math.abs(Math.cos(age * 3.4)),
			turn: Math.sin(age * 2.6) * 0.9 + gone * 2.4,
			wide: tall * (banner ? 0.1 : 0.05),
			x: palm.at[0] + palm.size[0] * 0.6 + gone ** 1.25 * wide * 0.42,
			y:
				palm.at[1] +
				palm.size[1] * 0.2 +
				Math.sin(age * 2.1) * tall * 0.07 +
				gone * tall * 0.24,
		});
	};

	const drawFire = (pen: CanvasRenderingContext2D, bits: HTMLImageElement) => {
		const wind = blow();
		const size = stage.night ? 1 : DAY_FIRE;
		for (const [i, [x, y, full]] of view.torches.entries()) {
			const wide = full * size;
			const frame = FLAMES[Math.floor(stage.clock * 11 + i * 3) % 8] as Cell;
			const high = wide * (112 / 64);
			pen.save();
			pen.translate(x, y);
			pen.rotate(0.12 + 0.75 * Math.max(wind, gustAt(x / view.wide)));
			stamp(pen, bits, frame, { wide, x: 0, y: -high * 0.4 });
			pen.restore();
		}
	};

	/** All that is left when the sand is thickest. */
	const drawEyes = (pen: CanvasRenderingContext2D, thick: number) => {
		const age = weather.storm(stage.clock);
		const lit = Math.max(
			soft((age - ROLLS + 1) / 1.4) * soft((CLEARS + 2 - age) / 1.6),
			stage.night ? 0.16 + 0.07 * Math.sin(stage.clock * 0.9) : 0
		);
		const beat = 0.9 + 0.1 * Math.sin(age * 5);
		pen.globalCompositeOperation = "lighter";
		for (const [x, y] of view.eyes) {
			for (const [dot, wide, alpha] of [
				[halo, 7.5, 0.5 * thick],
				[halo, 3.2, 0.7],
				[ember, 1.5, 1],
			] as const) {
				stamp(pen, dot, DOT, {
					alpha: lit * alpha * beat,
					wide: view.glow * wide,
					x,
					y,
				});
			}
		}
		pen.globalCompositeOperation = "source-over";
	};

	const drawWall = () => {
		const [at, thick] = wallAt();
		if (!wall) {
			return thick;
		}
		const left = at - LONG * FRONT;
		if (banner) {
			// Its mask stays where it is, so the picture moves inside it.
			wall.style.backgroundPositionX = `${((left / (1 - LONG)) * 100).toFixed(2)}%`;
		} else {
			wall.style.transform = `translate3d(${((left / LONG) * 100).toFixed(3)}%, 0, 0)`;
		}
		return thick;
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const [at, power] = frontAt();
			const wind = Math.max(gustAt(0.5), blow());
			const flicker =
				0.72 +
				0.16 * Math.sin(clock * 9.1) * Math.sin(clock * 5.3) +
				0.12 * Math.sin(clock * 17);
			const dust = night ? 0.3 : 0.55;
			lights([
				flicker,
				dust * (0.75 + 0.6 * wind),
				dust * (0.25 + 1.2 * wind),
				drawWall(),
			]);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			drawFire(pen, pictures.bits);
			const scale = pictures.palms.width / view.sheet;
			for (const palm of view.palms) {
				const across = palm.at[0] / view.wide;
				drawPalm(pen, pictures.palms, palm, scale, leanOf(across, palm.bend));
			}
			drawSnakes(pen, pictures.bits);
			drawLeaf(pen, pictures.bits);
			drawFront(pen, pictures.front, at, power);
			drawEyes(pen, power);
		},
		fly: flyOf(root, stage, [0.95, 0.72], true),
		load: art.load,
		move: () => weather.move(stage.clock),
		open: () => undefined,
		// The palms are slow: only wind and storm need every picture.
		rest: () => {
			const { clock } = stage;
			const busy =
				clock < 6 ||
				weather.storm(clock) > 0 ||
				(weather.gust(clock) > 0 && weather.gust(clock) < LEAF_LIFE + 1);
			return busy ? 0 : 0.03;
		},
	});
}
