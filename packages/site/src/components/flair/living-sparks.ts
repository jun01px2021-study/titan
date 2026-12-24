// The fireworks of a living scene (living-show.ts, #1782): the shapes a burst
// takes, its sparks, and the puff and comet they are drawn with.

export type Kind = "peony" | "planet" | "ring" | "willow";

/** One firework: when it goes up, where it bursts and what it looks like. */
export interface Rocket {
	at: number;
	color: string;
	kind: Kind;
	power: number;
	x: number;
	y: number;
}

export interface Spark {
	age: number;
	color: string;
	drop: number;
	life: number;
	/** Where its burst was: by day the smoke draws a line from there. */
	ox: number;
	oy: number;
	size: number;
	vx: number;
	vy: number;
	x: number;
	y: number;
}

const TAU = Math.PI * 2;

/** The directions of a burst's sparks: how far each one flies, 0 to 1. */
function shape(kind: Kind, count: number): [x: number, y: number][] {
	const turns = Array.from({ length: count }, (_, i) => (i / count) * TAU);
	if (kind === "ring") {
		return turns.map((turn) => [Math.cos(turn), Math.sin(turn) * 0.45]);
	}
	if (kind === "planet") {
		// The ringed planet: a ball, and its ring laid over it at a slant.
		const lean = -0.42;
		return turns.flatMap((turn, i): [number, number][] => {
			if (i % 2 === 0) {
				return [[Math.cos(turn) * 0.5, Math.sin(turn) * 0.5]];
			}
			const x = Math.cos(turn);
			const y = Math.sin(turn) * 0.26;
			return [
				[
					x * Math.cos(lean) - y * Math.sin(lean),
					x * Math.sin(lean) + y * Math.cos(lean),
				],
			];
		});
	}
	return turns.map((turn) => {
		const far = Math.sqrt(0.12 + Math.random() * 0.88);
		return [Math.cos(turn) * far, Math.sin(turn) * far];
	});
}

/** A soft round puff in one colour, drawn once and stamped many times. */
export function puffOf(color: string): HTMLCanvasElement {
	const puff = document.createElement("canvas");
	puff.width = 64;
	puff.height = 64;
	const pen = puff.getContext("2d");
	if (pen) {
		const soft = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
		soft.addColorStop(0, color);
		soft.addColorStop(0.45, `${color}99`);
		soft.addColorStop(1, `${color}00`);
		pen.fillStyle = soft;
		pen.fillRect(0, 0, 64, 64);
	}
	return puff;
}

/** A spark flying to the right: a white-hot head and the tail behind it. */
export function cometOf(color: string): HTMLCanvasElement {
	const comet = document.createElement("canvas");
	comet.width = 96;
	comet.height = 24;
	const pen = comet.getContext("2d");
	if (pen) {
		const tail = pen.createLinearGradient(0, 0, 84, 0);
		tail.addColorStop(0, `${color}00`);
		tail.addColorStop(0.6, `${color}77`);
		tail.addColorStop(1, color);
		pen.fillStyle = tail;
		pen.beginPath();
		pen.moveTo(0, 12);
		pen.lineTo(84, 10);
		pen.lineTo(84, 14);
		pen.fill();
		const head = pen.createRadialGradient(84, 12, 0, 84, 12, 12);
		head.addColorStop(0, "#ffffff");
		head.addColorStop(0.2, color);
		head.addColorStop(0.34, `${color}66`);
		head.addColorStop(1, `${color}00`);
		pen.fillStyle = head;
		pen.fillRect(72, 0, 24, 24);
	}
	return comet;
}

/** The sparks of one burst. By day they are slower, bigger puffs of smoke. */
export function sparksOf(
	{ color, kind, x, y }: Rocket,
	{ many, night, reach }: { many: number; night: boolean; reach: number }
): Spark[] {
	const willow = kind === "willow";
	const speed = night ? reach : reach * 0.7;
	const tone = willow && night ? "#ffcf7a" : color;
	const life = willow ? 2.1 : 1.3;
	const drop = willow ? 0.12 : 0.05;
	return shape(kind, Math.round(many)).map(([dx, dy]) => ({
		age: 0,
		color: tone,
		drop,
		life: life + Math.random() * 0.5,
		ox: x,
		oy: y,
		size: night ? 1 : 0.6 + Math.random() * 0.7,
		vx: dx * speed,
		vy: dy * speed,
		x,
		y,
	}));
}

/** The haze that glows around a burst at night. */
export function haloOf({ color, x, y }: Rocket, reach: number): Spark {
	return {
		age: 0,
		color,
		drop: 0,
		life: 1.1,
		ox: x,
		oy: y,
		size: reach * 1.9,
		vx: 0,
		vy: 0,
		x,
		y,
	};
}
