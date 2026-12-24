// What the acts of the living scenes share (living-stage.ts, #1836): time and
// chance, pictures by day and by night, sheets of small pictures, light that
// fades in over the land, and points of light that drift (sparks, embers).
import { siteArt } from "@/lib/platform";

import { type LivingStage, pictureOf } from "./living-stage";

export type Spot = readonly [x: number, y: number];
export type Range = readonly [from: number, to: number];
/** One small picture on a sheet, in the sheet's pixels. */
export type Cell = readonly [
	x: number,
	y: number,
	width: number,
	height: number,
];

export const between = ([from, to]: Range) =>
	from + Math.random() * (to - from);
export const part = (value: number) => Math.min(1, Math.max(0, value));
/** 0 to 1 that starts and ends slowly. */
export const soft = (value: number) => part(value) ** 2 * (3 - 2 * part(value));
/** Up to 1 and back to 0: in over `rise`, out over the last `fall` seconds. */
export const swell = (age: number, life: number, rise: number, fall = rise) =>
	soft(age / rise) * soft((life - age) / fall);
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
export const pick = <T>(list: readonly T[]): T =>
	list[Math.floor(Math.random() * list.length)] as T;

/** An event that comes back: `due` is true once each time its time is up. */
export function repeat(wait: Range, first = between(wait)) {
	let next = first;
	return {
		due: (clock: number) => {
			if (clock < next) {
				return false;
			}
			next = clock + between(wait);
			return true;
		},
		/** It comes this many seconds from now at the earliest. */
		hold: (clock: number, seconds: number) => {
			next = Math.max(next, clock + seconds);
		},
	};
}

/** The pictures of one act by name; both modes, each loaded when needed. */
export function artOf<Name extends string>(
	stage: LivingStage,
	files: (night: boolean) => Record<Name, string>
) {
	type Art = Record<Name, HTMLImageElement>;
	const arts: { day?: Art; night?: Art } = {};
	const mode = () => (stage.night ? "night" : "day");
	let wanted = "";
	const load = async () => {
		const now = mode();
		wanted = now;
		const named = Object.entries<string>(files(stage.night));
		const loaded = await Promise.all(
			named.map(
				async ([name, path]) => [name, await pictureOf(siteArt(path))] as const
			)
		);
		arts[now] ??= Object.fromEntries(loaded) as Art;
	};
	return {
		load,
		/** The pictures of this mode, or none while they load. */
		now: (): Art | undefined => {
			const art = arts[mode()];
			if (!art && wanted !== mode()) {
				// The viewer changed between light and dark.
				load().catch(() => undefined);
			}
			return art;
		},
	};
}

/** Layers with light already drawn, faded by the act. */
export function lightsOf(root: HTMLElement, names: readonly string[]) {
	const layers = names.map((name) =>
		root.querySelector<HTMLElement>(`.theme-layer--${name}`)
	);
	return (levels: readonly number[]) => {
		for (const [i, layer] of layers.entries()) {
			layer?.style.setProperty("opacity", part(levels[i] ?? 0).toFixed(3));
		}
	};
}

/**
 * Rain or sand that goes by fast: `seconds` for one tile of each of its layers,
 * down, or `across` from the left. As CSS animations, layers this large and
 * fast held back every other picture of the page for a second at a time.
 */
export function flyOf(
	root: HTMLElement,
	stage: LivingStage,
	seconds: readonly number[],
	across = false
) {
	const layers = seconds.map((_, i) =>
		root.querySelector<HTMLElement>(`.theme-layer--snow-${i}`)
	);
	return () => {
		for (const [i, layer] of layers.entries()) {
			const gone = (stage.clock / (seconds[i] ?? 1)) % 1;
			const by = `calc(var(--tile) * ${gone.toFixed(4)})`;
			layer?.style.setProperty(
				"transform",
				across ? `translate3d(${by}, 0, 0)` : `translate3d(0, ${by}, 0)`
			);
		}
	};
}

/** Empties the canvas. Its pen then draws in the pixels of the layers. */
export function wipe(
	{ canvas, pen }: LivingStage,
	tall: number
): CanvasRenderingContext2D | null {
	if (!(canvas && pen)) {
		return null;
	}
	pen.setTransform(1, 0, 0, 1, 0, 0);
	pen.globalAlpha = 1;
	pen.globalCompositeOperation = "source-over";
	pen.clearRect(0, 0, canvas.width, canvas.height);
	const scale = canvas.height / tall;
	pen.setTransform(scale, 0, 0, scale, 0, 0);
	return pen;
}

/** One small picture of a sheet around its middle, `wide` pixels across. */
export function stamp(
	pen: CanvasRenderingContext2D,
	sheet: CanvasImageSource,
	[x, y, width, height]: Cell,
	at: {
		alpha?: number;
		/** Mirrored, or seen from the side: how much of its width shows. */
		flat?: number;
		turn?: number;
		wide: number;
		x: number;
		y: number;
	}
) {
	const alpha = part(at.alpha ?? 1);
	if (alpha < 0.01) {
		return;
	}
	const tall = (at.wide * height) / width;
	pen.save();
	pen.globalAlpha = alpha;
	pen.translate(at.x, at.y);
	pen.rotate(at.turn ?? 0);
	pen.scale(at.flat ?? 1, 1);
	pen.drawImage(
		sheet,
		x,
		y,
		width,
		height,
		-at.wide / 2,
		-tall / 2,
		at.wide,
		tall
	);
	pen.restore();
}

/** Where every point of light is on its own small picture. */
export const DOT: Cell = [0, 0, 32, 32];

/** A soft point of light with a bright middle, drawn once. */
export function dotOf(colour: string): HTMLCanvasElement {
	const dot = document.createElement("canvas");
	dot.width = DOT[2];
	dot.height = DOT[3];
	const pen = dot.getContext("2d");
	if (pen) {
		const light = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
		light.addColorStop(0, "#fff");
		light.addColorStop(0.18, colour);
		light.addColorStop(1, "transparent");
		pen.fillStyle = light;
		pen.fillRect(...DOT);
	}
	return dot;
}

/** Points of light that come up one after another and drift off. */
export function motes(kind: {
	/** How far one goes in its life. */
	by: () => Spot;
	colour: string;
	/** Seconds between two. */
	every: Range;
	/** Where one starts. */
	from: () => Spot;
	life: Range;
	/** How far it swings to each side. */
	sway: number;
	wide: Range;
}) {
	const dot = dotOf(kind.colour);
	const next = repeat(kind.every);
	let all: {
		born: number;
		by: Spot;
		from: Spot;
		life: number;
		turn: number;
		wide: number;
	}[] = [];
	const add = (clock: number) => {
		all.push({
			born: clock,
			by: kind.by(),
			from: kind.from(),
			life: between(kind.life),
			turn: Math.random() * 6.3,
			wide: between(kind.wide),
		});
	};
	return {
		/** Many at once. */
		burst: (clock: number, count: number) => {
			for (let i = 0; i < count; i += 1) {
				add(clock);
			}
		},
		draw: (pen: CanvasRenderingContext2D, clock: number, power: number) => {
			for (const { born, by, from, life, turn, wide } of all) {
				const age = clock - born;
				const gone = age / life;
				stamp(pen, dot, DOT, {
					alpha:
						swell(age, life, 0.3, life * 0.6) *
						power *
						(0.75 + 0.25 * Math.sin(age * 9 + turn)),
					wide: wide * (1 - gone * 0.5),
					x: from[0] + by[0] * gone + Math.sin(age * 1.7 + turn) * kind.sway,
					y: from[1] + by[1] * gone,
				});
			}
		},
		move: (clock: number) => {
			if (next.due(clock)) {
				add(clock);
			}
			all = all.filter(({ born, life }) => clock - born < life);
		},
	};
}
