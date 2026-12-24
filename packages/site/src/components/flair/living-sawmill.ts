// The mill of Sawmill in the Rain (#1836), an act of living-stage.ts. The rain
// starts with a few drops, a crow comes in and shakes itself dry now and then,
// water drips from the eaves and mist climbs out of the trees. Rarely the big
// saw runs: its light fills the shed, a log goes through, and the crow leaves
// until it is quiet. The rain itself is two layers that flyOf moves.
import { createCrow, crowArt } from "./living-crow";
import {
	artOf,
	between,
	type Cell,
	flyOf,
	lightsOf,
	motes,
	part,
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

/** Water on the ground: its middle, and how far it reaches. */
type Pool = readonly [x: number, y: number, wide: number, high: number];

interface View {
	/** The chips fly out from here: this far across and down. */
	chips: { across: Range; down: Range; from: Spot };
	crow: { from: Spot; perch: Spot; wide: number };
	/** The edge of the roof, and where its drops land. */
	eaves: { foot: Spot; from: Spot; to: Spot };
	/** Mist climbs here. */
	hills: readonly Spot[];
	pools: readonly Pool[];
	/** The saw is seen from the yard only. */
	shed: boolean;
	tall: number;
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		chips: { across: [-0.05, 0.09], down: [0.03, 0.2], from: [902, 346] },
		crow: { from: [1290, -40], perch: [797, 104], wide: 62 },
		eaves: { foot: [372, 372], from: [616, 306], to: [1190, 305] },
		hills: [
			[250, 190],
			[520, 200],
			[1010, 170],
			[1300, 130],
			[1590, 110],
		],
		pools: [],
		shed: false,
		tall: 432,
		wide: 1728,
	},
	page: {
		chips: { across: [0.02, 0.2], down: [-0.12, 0.05], from: [150, 985] },
		crow: { from: [2160, 330], perch: [1862, 919], wide: 128 },
		eaves: { foot: [1062, 1088], from: [100, 831], to: [1090, 817] },
		hills: [
			[1330, 760],
			[1480, 700],
			[1640, 540],
			[1850, 520],
		],
		pools: [
			[455, 1190, 75, 65],
			[1290, 1215, 180, 48],
		],
		shed: true,
		tall: 1296,
		wide: 2073,
	},
};

/** The opening of the shed, between its post and the ladder. */
const OPENING: readonly Spot[] = [
	[114, 836],
	[677, 836],
	[677, 1060],
	[90, 1110],
];
/** The blade on the page: its middle, and one of the game's units to the right
 * and down in its picture. It stands in a table, seen from its left end to its
 * right. */
const BLADE = {
	down: [-0.155, 1.147],
	middle: [134, 1022],
	right: [1.501, -0.16],
	table: [
		[-17, 1049],
		[272, 1019],
	],
	wide: 200,
} as const;
/** The way of the log over the table, in the game's units: a place at each end
 * and how many pixels one unit is there. */
const WAY = {
	far: { at: [764.8, 936.2], scale: 0.769 },
	long: 980,
	near: { at: [-623.5, 1065.1], scale: 1.5267 },
} as const;
const LOG = { long: 390, tall: 60, wide: 400 } as const;
/** Where on its way the middle of the log starts and ends, and the saw is. */
const LOG_WAY = [65, 1105] as const;
const SAW_AT = 374;

/** Seconds of one run of the saw: it is up to speed, the log, all quiet. */
const FAST = 2.6;
const LOG_OUT = 8.8;
const QUIET = 12;
const BIG = [36, 58] as const;
/** How fast the blade turns, in radians a second. */
const TURN = 21;

/** The act's own pictures, by day or by night. */
export const sawmillArt = (night: boolean) => {
	const mode = night ? "night" : "day";
	return {
		...crowArt(night),
		log: `/themes/sawmill/log-${mode}.webp`,
		saw: `/themes/sawmill/saw-${mode}.webp`,
	};
};

/** A soft patch of mist, drawn once. */
function mistOf(colour: string) {
	const patch = document.createElement("canvas");
	patch.width = 64;
	patch.height = 64;
	const pen = patch.getContext("2d");
	if (pen) {
		const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
		fade.addColorStop(0, `rgb(${colour} / 0.9)`);
		fade.addColorStop(0.5, `rgb(${colour} / 0.35)`);
		fade.addColorStop(1, `rgb(${colour} / 0)`);
		pen.fillStyle = fade;
		pen.fillRect(0, 0, 64, 64);
	}
	return patch;
}
const PATCH: Cell = [0, 0, 64, 64];

/** Drops from the eaves, and the rings they and the rain leave in water. */
function dripsOf({ eaves, pools, tall }: View) {
	const FALL = 0.55;
	const RING = 0.9;
	const drip = repeat([0.07, 0.2]);
	const rain = repeat([0.05, 0.14]);
	let drops: { born: number; foot: number; x: number; y: number }[] = [];
	let rings: { born: number; wide: number; x: number; y: number }[] = [];
	const land = (born: number, x: number, y: number, wide: number) => {
		rings.push({ born, wide: wide * tall, x, y });
	};
	return {
		draw: (pen: CanvasRenderingContext2D, clock: number, colour: string) => {
			pen.strokeStyle = colour;
			pen.lineCap = "round";
			pen.lineWidth = tall / 620;
			for (const { born, foot, x, y } of drops) {
				const gone = part((clock - born) / FALL);
				const low = y + (foot - y) * gone * gone;
				pen.globalAlpha = 0.75 * soft(gone * 5);
				pen.beginPath();
				pen.moveTo(x, low - gone * tall * 0.017);
				pen.lineTo(x, low);
				pen.stroke();
			}
			for (const { born, wide, x, y } of rings) {
				const gone = part((clock - born) / RING);
				const size = wide * (0.15 + 0.85 * Math.sqrt(gone));
				pen.globalAlpha = 0.5 * (1 - gone) ** 1.5;
				pen.beginPath();
				pen.ellipse(x, y, size, size * 0.3, 0, 0, Math.PI * 2);
				pen.stroke();
			}
		},
		move: (clock: number, power: number) => {
			if (drip.due(clock)) {
				const along = Math.random();
				const mix = ([from, to]: Spot) => from + (to - from) * along;
				drops.push({
					born: clock,
					foot: mix(eaves.foot),
					x: mix([eaves.from[0], eaves.to[0]]),
					y: mix([eaves.from[1], eaves.to[1]]),
				});
			}
			for (const { born, foot, x } of drops) {
				if (clock - born >= FALL) {
					land(clock, x, foot, 0.008);
				}
			}
			drops = drops.filter(({ born }) => clock - born < FALL);
			if (pools.length > 0 && rain.due(clock) && Math.random() < power) {
				const [x, y, wide, high] = pick(pools);
				const turn = Math.random() * Math.PI * 2;
				const far = Math.sqrt(Math.random());
				land(
					clock,
					x + Math.cos(turn) * far * wide,
					y + Math.sin(turn) * far * high,
					between([0.008, 0.02])
				);
			}
			rings = rings.filter(({ born }) => clock - born < RING);
		},
	};
}

/** A place on the way of the log, and how large one unit is there. */
function placeOf(units: number) {
	const { far, long, near } = WAY;
	const there = units / long / far.scale;
	const here = (1 - units / long) / near.scale;
	const all = here + there;
	const mix = (i: 0 | 1) => (near.at[i] * here + far.at[i] * there) / all;
	return { scale: 1 / all, x: mix(0), y: mix(1) };
}

const shape = (pen: CanvasRenderingContext2D, corners: readonly Spot[]) => {
	pen.beginPath();
	for (const corner of corners) {
		pen.lineTo(...corner);
	}
	pen.closePath();
};

/** The blade in its table; the faster it turns, the less its teeth show. */
function drawBlade(
	pen: CanvasRenderingContext2D,
	picture: HTMLImageElement,
	turn: number,
	speed: number
) {
	const { down, middle, right, table, wide } = BLADE;
	pen.save();
	shape(pen, [[table[0][0], 800], [table[1][0], 800], table[1], table[0]]);
	pen.clip();
	pen.transform(right[0], right[1], down[0], down[1], middle[0], middle[1]);
	const cell: Cell = [0, 0, picture.width, picture.height];
	for (const [behind, alpha] of [
		[0, 1],
		[0.07, 0.55],
		[0.14, 0.35],
	] as const) {
		stamp(pen, picture, cell, {
			alpha: behind > 0 ? alpha * speed : 1,
			turn: turn - behind,
			wide,
			x: 0,
			y: 0,
		});
	}
	pen.restore();
}

/** The log with its middle `at` so many units on its way. */
function drawLog(
	pen: CanvasRenderingContext2D,
	picture: HTMLImageElement,
	at: number
) {
	const { long, tall, wide } = LOG;
	const middle = placeOf(at);
	const from = placeOf(at - wide / 2);
	const to = placeOf(at + wide / 2);
	pen.save();
	pen.transform(
		(to.x - from.x) / wide,
		(to.y - from.y) / wide,
		0,
		middle.scale,
		(from.x + to.x) / 2,
		(from.y + to.y) / 2
	);
	pen.globalAlpha = 0.45;
	pen.fillStyle = "#120a04";
	pen.beginPath();
	pen.ellipse(0, tall * 0.42, long / 2, tall * 0.14, 0, 0, Math.PI * 2);
	pen.fill();
	pen.globalAlpha = 1;
	pen.drawImage(picture, -wide / 2, -tall / 2, wide, tall);
	// The cut is as long as what went past the blade.
	const front = long / 2;
	const cut = Math.max(-front, SAW_AT - at);
	if (cut < front) {
		pen.globalAlpha = 0.8;
		pen.strokeStyle = "#f0c98f";
		pen.lineWidth = 1.6;
		pen.beginPath();
		pen.moveTo(cut, -tall * 0.2);
		pen.lineTo(front - 3, -tall * 0.2);
		pen.stroke();
	}
	pen.restore();
}

/** One run of the big saw, now and then. */
function sawOf(view: View, small: boolean) {
	const { chips, shed, tall } = view;
	const big = repeat(BIG, 15);
	const chip = (colour: string, life: Range, wide: Range) =>
		motes({
			by: () => [between(chips.across) * tall, between(chips.down) * tall],
			colour,
			// None by themselves: they come while the saw cuts.
			every: [1e9, 1e9],
			from: () => chips.from,
			life,
			sway: tall / 400,
			wide,
		});
	const dust = chip("#d9a566", [0.9, 2.2], [tall / 190, tall / 80]);
	const sparks = chip("#ffc46b", [0.3, 0.8], [tall / 160, tall / 90]);
	const throws = repeat([0.03, 0.07]);
	let began = Number.NEGATIVE_INFINITY;
	let turn = 0;

	const since = (clock: number) => clock - began;
	const speed = (clock: number) =>
		soft(since(clock) / FAST) * soft((QUIET - since(clock)) / (QUIET - 8));
	const logAt = (clock: number) => {
		const gone = (since(clock) - FAST) / (LOG_OUT - FAST);
		return LOG_WAY[0] + (LOG_WAY[1] - LOG_WAY[0]) * gone;
	};
	const cuts = (clock: number) =>
		since(clock) < QUIET && Math.abs(logAt(clock) - SAW_AT) < LOG.long / 2;

	return {
		draw: (
			pen: CanvasRenderingContext2D,
			clock: number,
			pictures: Record<"log" | "saw", HTMLImageElement>
		) => {
			if (shed) {
				pen.save();
				shape(pen, OPENING);
				pen.clip();
				drawBlade(pen, pictures.saw, turn, speed(clock));
				if (since(clock) > FAST && since(clock) < LOG_OUT) {
					drawLog(pen, pictures.log, logAt(clock));
				}
				pen.restore();
			}
			dust.draw(pen, clock, 0.8);
			pen.globalCompositeOperation = "lighter";
			sparks.draw(pen, clock, 1);
			pen.globalCompositeOperation = "source-over";
		},
		/** The light it throws, which breathes a little while it cuts. */
		light: (clock: number) =>
			speed(clock) *
			(0.88 + (cuts(clock) ? 0.1 : 0.03) * Math.sin(clock * 6.5)),
		loud: (clock: number) => since(clock) > 0.8 && since(clock) < QUIET - 1,
		move: (clock: number, dt: number) => {
			if (big.due(clock)) {
				began = clock;
			}
			turn = (turn + speed(clock) * TURN * dt) % (Math.PI * 2);
			if (cuts(clock) && throws.due(clock)) {
				dust.burst(clock, small ? 1 : 3);
				sparks.burst(clock, shed ? 1 : 0);
			}
			dust.move(clock);
			sparks.move(clock);
		},
		runs: (clock: number) => since(clock) < QUIET + 2,
	};
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const art = artOf(stage, sawmillArt);
	const lights = lightsOf(root, ["lamp-a", "snow-0", "snow-1"]);
	const mist = { day: mistOf("236 240 235"), night: mistOf("74 98 91") };
	const drips = dripsOf(view);
	const saw = sawOf(view, banner || stage.touch);
	const crow = createCrow(view.crow);
	/** First a few drops, then it is properly raining. */
	const rain = () => soft((stage.clock - 0.6) / 6);

	const drawMist = (pen: CanvasRenderingContext2D) => {
		const LIFE = 15;
		for (const [i, [x, y]] of view.hills.entries()) {
			const age = (stage.clock + LIFE * (0.5 + i * 0.37)) % LIFE;
			const gone = age / LIFE;
			stamp(pen, stage.night ? mist.night : mist.day, PATCH, {
				alpha: 0.42 * swell(age, LIFE, 5),
				wide: view.tall * (0.28 + gone * 0.2),
				x: x + gone * view.tall * 0.09,
				y: y - gone * view.tall * 0.13,
			});
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			lights([saw.light(clock), 0.55 * rain(), 0.5 * soft((clock - 2.4) / 6)]);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			drawMist(pen);
			saw.draw(pen, clock, pictures);
			drips.draw(pen, clock, night ? "#a9c4ba" : "#f7faf6");
			crow.draw(pen, clock, pictures.crows);
		},
		fly: flyOf(root, stage, [1.5, 1.05]),
		load: art.load,
		move: (dt) => {
			const { clock } = stage;
			saw.move(clock, dt);
			drips.move(clock, rain());
			crow.move(clock, saw.loud(clock));
		},
		open: () => undefined,
		// Drops fall all the time, but only the saw and the crow are quick.
		rest: () => {
			const { clock } = stage;
			return saw.runs(clock) || crow.busy(clock) ? 0 : 0.03;
		},
	});
}
