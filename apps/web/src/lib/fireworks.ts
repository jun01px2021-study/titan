/**
 * The New Year show on titan.tf (#1540): what goes up when (`showPlan`) and the
 * particles it leaves (`Fireworks`), drawn on one canvas by
 * components/new-year/new-year-show.tsx. Plain canvas, no pictures and no
 * library. Only the New Year chunk imports this file.
 *
 * Nothing flashes the whole screen, and the number of particles alive is
 * capped (`LIMITS`), lower on a phone.
 */

export interface Stage {
	height: number;
	/** A narrow window: fewer and smaller shells. */
	phone: boolean;
	width: number;
}

export const SHAPES = ["peony", "ring", "willow", "star", "crackle"] as const;
export type Shape = (typeof SHAPES)[number];

/** A rocket: where it opens, as fractions of the window. */
export interface Shell {
	at: number;
	color: number;
	kind: "shell";
	second: number;
	shape: Shape;
	size: number;
	x: number;
	y: number;
}

/** Confetti: thrown in from both sides, or let down from the top. */
export interface Paper {
	at: number;
	from: "sides" | "top";
	kind: "paper";
}

export type Cue = Shell | Paper;

/** How many colours a palette has (`--ny-0` to `--ny-5` in new-year.css). */
export const COLORS = 6;
/** Willows are always gold, the first colour. */
const GOLD = 0;

/** Most particles alive at once. */
export const LIMITS = {
	desktop: { paper: 170, sparks: 900 },
	phone: { paper: 70, sparks: 320 },
} as const;
const PER_SHELL = { desktop: 72, phone: 38 } as const;
const PER_PAPER = { desktop: 84, phone: 34 } as const;

/** The visitor's own midnight is the long show; any other zone's is short. */
export const SHOWS = {
	other: { every: 1300, finale: 5, length: 12_000, opening: 4, paper: 6000 },
	own: { every: 850, finale: 14, length: 30_000, opening: 8, paper: 7000 },
} as const;
const OPENING_MS = 900;
const FINALE_MS = 3500;
const PHONE_SHARE = 0.6;

const TAU = Math.PI * 2;
/** How long a rocket climbs. */
const RISE_MS = 850;
/** After a stall one step moves the show on by no more than this. */
const MAX_STEP_MS = 50;
/** How sparks fly: `life` in seconds, `tail` in seconds of flight. */
const FLIGHT = {
	plain: { drag: 2.1, gravity: 55, life: [1.1, 1.8], tail: 0.08 },
	willow: { drag: 1.7, gravity: 95, life: [1.9, 2.8], tail: 0.16 },
} as const;
const PAPER_DRAG = 1.6;
const PAPER_GRAVITY = 190;
const PAPER_FADE = 1;

type Random = () => number;

const between = (random: Random, min: number, max: number) =>
	min + random() * (max - min);
const pick = (random: Random, count: number) =>
	Math.min(count - 1, Math.floor(random() * count));

function shell(at: number, x: number, random: Random): Shell {
	const shape = SHAPES[pick(random, SHAPES.length)] ?? "peony";
	const color = shape === "willow" ? GOLD : pick(random, COLORS);
	return {
		at,
		color,
		kind: "shell",
		second: (color + 1 + pick(random, COLORS - 1)) % COLORS,
		shape,
		size: between(random, 0.75, 1.25),
		x,
		y: between(random, 0.12, 0.48),
	};
}

/**
 * Everything one show sets off, in order: an opening volley across the window
 * with confetti from both sides, a steady middle, and a finale.
 */
export function showPlan(
	own: boolean,
	phone: boolean,
	random: Random = Math.random
): Cue[] {
	const show = own ? SHOWS.own : SHOWS.other;
	const share = phone ? PHONE_SHARE : 1;
	const cues: Cue[] = [];
	const volley = (from: number, over: number, shells: number) => {
		const count = Math.max(3, Math.round(shells * share));
		for (let i = 0; i < count; i += 1) {
			const x = (i + between(random, 0.25, 0.75)) / count;
			cues.push(shell(from + (over * i) / count, x, random));
		}
	};
	const finaleAt = show.length - FINALE_MS;
	volley(0, OPENING_MS, show.opening);
	const every = show.every / share;
	for (let at = OPENING_MS + every; at < finaleAt; at += every) {
		cues.push(shell(at, between(random, 0.08, 0.92), random));
	}
	volley(finaleAt, FINALE_MS, show.finale);

	cues.push({ at: 0, from: "sides", kind: "paper" });
	for (let at = show.paper; at < finaleAt; at += show.paper) {
		cues.push({ at, from: "top", kind: "paper" });
	}
	cues.push({ at: finaleAt, from: "sides", kind: "paper" });
	return cues.sort((a, b) => a.at - b.at);
}

interface Rocket {
	age: number;
	from: number;
	shell: Shell;
}

interface Spark {
	age: number;
	color: number;
	drag: number;
	gravity: number;
	life: number;
	/** The length of its tail, in seconds of flight. */
	tail: number;
	twinkle: boolean;
	vx: number;
	vy: number;
	width: number;
	x: number;
	y: number;
}

interface Slip {
	age: number;
	angle: number;
	color: number;
	height: number;
	life: number;
	spin: number;
	/** The flutter: how far the slip has turned over, and how fast. */
	turn: number;
	turning: number;
	vx: number;
	vy: number;
	width: number;
	x: number;
	y: number;
}

/** Where spark `i` of `count` flies, 1 = the edge of the burst. */
function direction(
	shape: Shape,
	i: number,
	count: number,
	tilt: number,
	random: Random
): [number, number] {
	if (shape === "ring") {
		const angle = (i / count) * TAU;
		const x = Math.cos(angle);
		const y = Math.sin(angle) * 0.45;
		return [
			x * Math.cos(tilt) - y * Math.sin(tilt),
			x * Math.sin(tilt) + y * Math.cos(tilt),
		];
	}
	if (shape === "star") {
		// Along the outline of a five-pointed star, corner to corner.
		const along = (i / count) * 10;
		const corner = Math.floor(along);
		const at = (k: number): [number, number] => {
			const reach = k % 2 === 0 ? 1 : 0.42;
			const angle = (k / 10) * TAU - Math.PI / 2;
			return [Math.cos(angle) * reach, Math.sin(angle) * reach];
		};
		const [x0, y0] = at(corner);
		const [x1, y1] = at(corner + 1);
		const part = along - corner;
		return [x0 + (x1 - x0) * part, y0 + (y1 - y0) * part];
	}
	const angle = random() * TAU;
	const reach = 0.15 + 0.85 * Math.sqrt(random());
	return [Math.cos(angle) * reach, Math.sin(angle) * reach];
}

/** Where a slip of paper starts and how fast: `i` alternates left and right. */
function launch(
	from: Paper["from"],
	i: number,
	{ height, width }: Stage,
	random: Random
): Pick<Slip, "vx" | "vy" | "x" | "y"> {
	if (from === "top") {
		return {
			vx: between(random, -30, 30),
			vy: PAPER_GRAVITY / PAPER_DRAG,
			x: random() * width,
			y: -between(random, 10, height * 0.4),
		};
	}
	const left = i % 2 === 0;
	const inward = between(random, 0.05, 0.6) * width * PAPER_DRAG;
	return {
		vx: left ? inward : -inward,
		vy: -between(random, 0.35, 0.95) * height * PAPER_DRAG,
		x: left ? -10 : width + 10,
		y: height * 0.9,
	};
}

/** One show, moved on by `step` and painted by `draw`. */
export class Fireworks {
	private readonly cues: readonly Cue[];
	private elapsed = 0;
	private next = 0;
	private readonly random: Random;
	private rockets: Rocket[] = [];
	private slips: Slip[] = [];
	private sparks: Spark[] = [];
	private stage: Stage;

	constructor(
		stage: Stage,
		cues: readonly Cue[],
		random: Random = Math.random
	) {
		this.stage = stage;
		this.cues = cues;
		this.random = random;
	}

	/** Particles alive now. */
	get alive(): { paper: number; sparks: number } {
		return { paper: this.slips.length, sparks: this.sparks.length };
	}

	/** Everything has gone up and come down. */
	get over(): boolean {
		return (
			this.next >= this.cues.length &&
			this.rockets.length + this.slips.length + this.sparks.length === 0
		);
	}

	resize(stage: Stage) {
		this.stage = stage;
	}

	/** Moves the show on by `ms`, the time since the last frame. */
	step(ms: number) {
		const passed = Math.min(MAX_STEP_MS, Math.max(0, ms));
		this.elapsed += passed;
		this.moveSparks(passed / 1000);
		this.moveSlips(passed / 1000);
		const climbing: Rocket[] = [];
		for (const rocket of this.rockets) {
			rocket.age += passed;
			if (rocket.age < RISE_MS) {
				climbing.push(rocket);
			} else {
				this.burst(rocket.shell);
			}
		}
		this.rockets = climbing;
		let cue = this.cues[this.next];
		while (cue && cue.at <= this.elapsed) {
			this.fire(cue);
			this.next += 1;
			cue = this.cues[this.next];
		}
	}

	private fire(cue: Cue) {
		if (cue.kind === "paper") {
			this.throwPaper(cue.from);
			return;
		}
		// Rockets lean a little on the way up.
		const from = cue.x + between(this.random, -0.05, 0.05);
		this.rockets.push({ age: 0, from, shell: cue });
	}

	private burst({ color, second, shape, size, x, y }: Shell) {
		const { height, phone, width } = this.stage;
		const { random } = this;
		const device = phone ? "phone" : "desktop";
		const room = LIMITS[device].sparks - this.sparks.length;
		const count = Math.min(room, Math.round(PER_SHELL[device] * size));
		const willow = shape === "willow";
		// A phone is narrow, so its bursts take a larger part of the width.
		const reach = Math.min(width * (phone ? 0.38 : 0.2), height * 0.26) * size;
		const { drag, gravity, life, tail } = FLIGHT[willow ? "willow" : "plain"];
		const thickest = phone ? 2.2 : 2.8;
		const tilt = random() * TAU;
		for (let i = 0; i < count; i += 1) {
			const [dx, dy] = direction(shape, i, count, tilt, random);
			this.sparks.push({
				age: 0,
				color: i % 3 === 0 && !willow ? second : color,
				drag,
				gravity,
				life: between(random, life[0], life[1]),
				tail,
				twinkle: shape === "crackle",
				vx: dx * reach * drag,
				vy: dy * reach * drag,
				width: between(random, 1.4, thickest),
				x: x * width,
				y: y * height,
			});
		}
	}

	private throwPaper(from: Paper["from"]) {
		const { random, stage } = this;
		const { phone } = stage;
		const device = phone ? "phone" : "desktop";
		const room = LIMITS[device].paper - this.slips.length;
		const count = Math.min(room, PER_PAPER[device]);
		for (let i = 0; i < count; i += 1) {
			this.slips.push({
				...launch(from, i, stage, random),
				age: 0,
				angle: random() * TAU,
				color: pick(random, COLORS),
				height: between(random, 8, phone ? 11 : 14),
				life: between(random, 6, 9),
				spin: between(random, -3, 3),
				turn: random() * TAU,
				turning: between(random, 4, 9),
				width: between(random, 5, phone ? 7 : 9),
			});
		}
	}

	private moveSparks(seconds: number) {
		for (const spark of this.sparks) {
			const slow = Math.exp(-spark.drag * seconds);
			spark.age += seconds;
			spark.vx *= slow;
			spark.vy = spark.vy * slow + spark.gravity * seconds;
			spark.x += spark.vx * seconds;
			spark.y += spark.vy * seconds;
		}
		this.sparks = this.sparks.filter(({ age, life }) => age < life);
	}

	private moveSlips(seconds: number) {
		const slow = Math.exp(-PAPER_DRAG * seconds);
		for (const slip of this.slips) {
			slip.age += seconds;
			slip.angle += slip.spin * seconds;
			slip.turn += slip.turning * seconds;
			slip.vx = slip.vx * slow + Math.cos(slip.turn * 0.5) * 40 * seconds;
			slip.vy = slip.vy * slow + PAPER_GRAVITY * seconds;
			slip.x += slip.vx * seconds;
			slip.y += slip.vy * seconds;
		}
		const floor = this.stage.height + 20;
		this.slips = this.slips.filter(
			({ age, life, y }) => age < life && y < floor
		);
	}

	/** Paints this moment. `palette` holds the COLORS colours of the theme. */
	draw(ctx: CanvasRenderingContext2D, palette: readonly string[]) {
		ctx.clearRect(0, 0, this.stage.width, this.stage.height);
		ctx.lineCap = "round";
		this.drawRockets(ctx, palette);
		for (const spark of this.sparks) {
			const left = 1 - spark.age / spark.life;
			const flicker =
				spark.twinkle && left < 0.6
					? 0.35 + 0.65 * Math.abs(Math.sin(spark.age * 14 + spark.width * 9))
					: 1;
			ctx.globalAlpha = Math.min(1, left * 1.6) * flicker;
			ctx.strokeStyle = palette[spark.color] ?? "#fff";
			ctx.lineWidth = spark.width;
			ctx.beginPath();
			// No longer than it has flown, so a burst opens from one point.
			const tail = Math.min(spark.age, spark.tail);
			ctx.moveTo(spark.x - spark.vx * tail, spark.y - spark.vy * tail);
			ctx.lineTo(spark.x, spark.y);
			ctx.stroke();
		}
		for (const slip of this.slips) {
			ctx.save();
			ctx.globalAlpha = Math.min(1, (slip.life - slip.age) / PAPER_FADE);
			ctx.fillStyle = palette[slip.color] ?? "#fff";
			ctx.translate(slip.x, slip.y);
			ctx.rotate(slip.angle);
			ctx.scale(1, Math.cos(slip.turn));
			ctx.fillRect(-slip.width / 2, -slip.height / 2, slip.width, slip.height);
			ctx.restore();
		}
		ctx.globalAlpha = 1;
	}

	private drawRockets(
		ctx: CanvasRenderingContext2D,
		palette: readonly string[]
	) {
		const { height, width } = this.stage;
		ctx.lineWidth = 2;
		for (const { age, from, shell: target } of this.rockets) {
			const part = age / RISE_MS;
			// Quick off the ground, almost still where it opens.
			const climb = (p: number) => 1 - (1 - Math.max(0, p)) ** 2;
			const x = (p: number) => (from + (target.x - from) * climb(p)) * width;
			const y = (p: number) => (1 + (target.y - 1) * climb(p)) * height;
			ctx.globalAlpha = 0.9 - part * 0.4;
			ctx.strokeStyle = palette[target.color] ?? "#fff";
			ctx.beginPath();
			ctx.moveTo(x(part - 0.09), y(part - 0.09));
			ctx.lineTo(x(part), y(part));
			ctx.stroke();
		}
	}
}
