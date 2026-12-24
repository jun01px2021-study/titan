// The fireworks of Midnight Over Upward (#1782), an act of living-stage.ts:
// they go up behind the hill. By night a burst lights the buildings (two layers
// with that light already drawn, faded in and out); by day it is coloured smoke
// and paper.
import {
	cometOf,
	haloOf,
	type Kind,
	puffOf,
	type Rocket,
	type Spark,
	sparksOf,
} from "./living-sparks";
import { createStage, type LivingShow, present } from "./living-stage";

/** Seconds a rocket climbs before it bursts. */
const CLIMB = 0.9;
/** When the hands meet at twelve, in seconds after the scene opens. */
const MIDNIGHT = 1.7;
/** Seconds between two rockets of the calm part, and between two volleys. */
const CALM = [2.4, 5.2] as const;
const VOLLEY = [22, 34] as const;
/** The bursts left of the middle are warm and the others cool. */
const WARM = ["#ffb15a", "#ff8a4c", "#ffd98a", "#ff6b4a"] as const;
const COOL = ["#6fd3ff", "#8fb4ff", "#b8f0ff", "#9a8cff"] as const;
const DAY = ["#b8383b", "#e7b53b", "#5885a2", "#cf6a32", "#729e42"] as const;
/** Where the rockets burst: beside the tower, whose clock stays clear. */
const PLACES: Readonly<
	Record<"banner" | "page", readonly (readonly [number, number])[]>
> = {
	banner: [
		[0.05, 0.44],
		[0.7, 0.95],
	],
	page: [
		[0.03, 0.4],
		[0.68, 0.97],
	],
};
const DRAG = 1.9;

const between = ([from, to]: readonly [number, number]) =>
	from + Math.random() * (to - from);
const pick = <T>(from: readonly T[]): T =>
	from[Math.floor(Math.random() * from.length)] as T;

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const { canvas, pen, touch } = stage;
	const lights = [
		root.querySelector<HTMLElement>(".theme-layer--flash-1"),
		root.querySelector<HTMLElement>(".theme-layer--flash-2"),
	];
	const puffs = new Map<string, HTMLCanvasElement>();
	const comets = new Map<string, HTMLCanvasElement>();
	let sparks: Spark[] = [];
	let halos: Spark[] = [];
	let rockets: Rocket[] = [];
	const glow = [0, 0];
	let nextCalm = 0;
	let nextVolley = 0;

	const rocket = (at: number, kind: Kind, power = 1): Rocket => {
		const places = PLACES[banner ? "banner" : "page"];
		const x = between(pick(places));
		const tones = x < 0.5 ? WARM : COOL;
		return {
			at,
			color: pick(stage.night ? tones : DAY),
			kind,
			power,
			x: x * stage.ratio,
			y: banner ? 0.16 + Math.random() * 0.26 : 0.1 + Math.random() * 0.2,
		};
	};

	const volley = (from: number) => {
		const count = banner || touch ? 5 : 8;
		const kinds: readonly Kind[] = ["peony", "willow", "ring", "peony"];
		rockets.push(
			...Array.from({ length: count }, (_, i) =>
				rocket(from + i * 0.24 + Math.random() * 0.1, kinds[i % 4] ?? "peony")
			),
			{
				...rocket(from + count * 0.24 + 0.5, "planet", 1.35),
				x: stage.ratio * (banner ? 0.82 : 0.86),
				y: banner ? 0.32 : 0.18,
			}
		);
		nextVolley = from + between(VOLLEY);
		nextCalm = from + count * 0.24 + between(CALM);
	};

	const burst = (one: Rocket) => {
		const some = one.kind === "planet" ? 84 : 62;
		// By day each one draws a line of smoke, so fewer do.
		const many = some * (banner || touch ? 0.65 : 1) * (stage.night ? 1 : 0.42);
		const reach = (banner ? 0.62 : 0.36) * one.power;
		sparks.push(...sparksOf(one, { many, night: stage.night, reach }));
		if (stage.night) {
			halos.push(haloOf(one, reach));
		}
		const side = one.x < stage.ratio / 2 ? 0 : 1;
		glow[side] = Math.min(1, (glow[side] ?? 0) + 0.75 * one.power);
	};

	const puffFor = (color: string) => {
		const puff = puffs.get(color) ?? puffOf(color);
		puffs.set(color, puff);
		return puff;
	};
	const cometFor = (color: string) => {
		const comet = comets.get(color) ?? cometOf(color);
		comets.set(color, comet);
		return comet;
	};

	const drawSpark = (
		spark: Spark,
		tall: number,
		by: CanvasRenderingContext2D
	) => {
		const left = 1 - spark.age / spark.life;
		const x = spark.x * tall;
		const y = spark.y * tall;
		if (stage.night) {
			// It flickers just before it goes out.
			const flicker = left < 0.35 ? 0.45 + Math.random() * 0.55 : 1;
			by.globalAlpha = Math.min(1, left * 1.7) * flicker;
			const speed = Math.hypot(spark.vx, spark.vy);
			const gone = Math.hypot(spark.x - spark.ox, spark.y - spark.oy);
			const long = tall * Math.min(gone * 0.7, gone * 0.2 + speed * 0.12);
			const wide = tall * (banner ? 0.055 : 0.019) * (0.6 + left * 0.4);
			by.translate(x, y);
			by.rotate(Math.atan2(spark.vy, spark.vx));
			by.drawImage(
				cometFor(spark.color),
				-long,
				-wide / 2,
				long + wide / 2,
				wide
			);
			by.setTransform(1, 0, 0, 1, 0, 0);
			return;
		}
		// A trail of smoke, thicker towards its head.
		const puff = puffFor(spark.color);
		const wide = tall * (banner ? 0.07 : 0.026) * (0.6 + (1 - left) * 0.8);
		const puffsLong = touch ? 6 : 10;
		by.globalAlpha = 0.6 * Math.min(1, left * 1.6);
		for (let i = 1; i <= puffsLong; i += 1) {
			const along = 0.3 + (0.7 * i) / puffsLong;
			const size = wide * (0.35 + along * 0.65) * spark.size;
			by.drawImage(
				puff,
				(spark.ox + (spark.x - spark.ox) * along) * tall - size / 2,
				(spark.oy + (spark.y - spark.oy) * along) * tall - size / 2,
				size,
				size
			);
		}
	};

	const drawRocket = (
		one: Rocket,
		tall: number,
		by: CanvasRenderingContext2D
	) => {
		const done = (stage.clock - one.at) / CLIMB;
		if (done < 0) {
			return;
		}
		// It slows down on its way up, from behind the hill.
		const height = 0.75 - (0.75 - one.y) * (1 - (1 - done) ** 2);
		by.globalAlpha = 0.75 * (1 - done * 0.6);
		by.strokeStyle = stage.night ? "#ffe2ab" : "#ffffff";
		by.lineWidth = Math.max(1, tall * (banner ? 0.007 : 0.0024));
		by.beginPath();
		by.moveTo(one.x * tall, height * tall);
		by.lineTo(one.x * tall, (height + 0.05 * (1 - done)) * tall);
		by.stroke();
	};

	const move = (dt: number) => {
		if (stage.clock > nextVolley) {
			volley(stage.clock);
		} else if (stage.clock > nextCalm) {
			const kind = pick<Kind>(["peony", "willow", "ring"]);
			rockets.push(rocket(stage.clock, kind));
			nextCalm = stage.clock + between(CALM);
		}
		for (const one of rockets.filter((r) => stage.clock - r.at >= CLIMB)) {
			burst(one);
		}
		rockets = rockets.filter((r) => stage.clock - r.at < CLIMB);
		const slow = Math.exp(-DRAG * dt);
		for (const spark of sparks) {
			spark.age += dt;
			spark.vx *= slow;
			spark.vy = spark.vy * slow + spark.drop * dt;
			spark.x += spark.vx * dt;
			spark.y += spark.vy * dt;
		}
		sparks = sparks.filter((spark) => spark.age < spark.life);
		for (const halo of halos) {
			halo.age += dt;
		}
		halos = halos.filter((halo) => halo.age < halo.life);
		for (const side of [0, 1]) {
			const light = (glow[side] ?? 0) * Math.exp(-3.4 * dt);
			glow[side] = light < 0.01 ? 0 : light;
		}
	};

	const draw = () => {
		for (const [side, light] of lights.entries()) {
			light?.style.setProperty(
				"opacity",
				((glow[side] ?? 0) * (stage.night ? 1 : 0.35)).toFixed(3)
			);
		}
		if (!(pen && canvas)) {
			return;
		}
		pen.globalAlpha = 1;
		pen.clearRect(0, 0, canvas.width, canvas.height);
		pen.globalCompositeOperation = stage.night ? "lighter" : "source-over";
		pen.lineCap = "round";
		for (const { age, color, life, size, x, y } of halos) {
			const wide = size * canvas.height;
			pen.globalAlpha = 0.36 * (1 - age / life);
			pen.drawImage(
				puffFor(color),
				x * canvas.height - wide / 2,
				y * canvas.height - wide / 2,
				wide,
				wide
			);
		}
		for (const one of rockets) {
			drawRocket(one, canvas.height, pen);
		}
		for (const spark of sparks) {
			drawSpark(spark, canvas.height, pen);
		}
	};

	const moving = () =>
		sparks.length > 0 || rockets.length > 0 || glow.some((light) => light > 0);

	return present(root, stage, {
		draw,
		move,
		open: () => volley(MIDNIGHT - CLIMB),
		rest: () => (moving() ? 0 : Math.min(nextCalm, nextVolley) - stage.clock),
	});
}
