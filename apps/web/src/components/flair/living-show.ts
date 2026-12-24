// What moves in a living scene (living-scene.tsx, #1782): the layers follow the
// pointer or the scroll, and fireworks go up behind the hill. By night a burst
// lights the buildings (two layers with that light already drawn, faded in and
// out); by day it is coloured smoke and paper. It rests while nothing moves.

import {
	cometOf,
	haloOf,
	type Kind,
	puffOf,
	type Rocket,
	type Spark,
	sparksOf,
} from "./living-sparks";

export interface LivingShow {
	pause: () => void;
	play: () => void;
}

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
const isNight = () => document.documentElement.classList.contains("dark");

/** Waits for the pictures of the layers, so the scene never shows in parts. */
async function pictures(layers: Iterable<Element>): Promise<void> {
	const waits = [...layers].map((layer) => {
		const url = getComputedStyle(layer).backgroundImage.slice(5, -2);
		const image = new Image();
		image.src = url;
		return image.decode();
	});
	await Promise.all(waits);
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const canvas = root.querySelector("canvas");
	const pen = canvas?.getContext("2d") ?? null;
	const lights = [
		root.querySelector<HTMLElement>(".theme-layer--flash-1"),
		root.querySelector<HTMLElement>(".theme-layer--flash-2"),
	];
	const touch = window.matchMedia("(pointer: coarse)").matches;
	const puffs = new Map<string, HTMLCanvasElement>();
	const comets = new Map<string, HTMLCanvasElement>();
	let sparks: Spark[] = [];
	let halos: Spark[] = [];
	let rockets: Rocket[] = [];
	const glow = [0, 0];
	const aim = { x: 0, y: 0 };
	const now = { x: 0, y: 0 };
	let night = isNight();
	let ratio = 1;
	let clock = 0;
	let nextCalm = 0;
	let nextVolley = 0;
	let frame = 0;
	let nap = 0;
	let last = 0;
	let opened = false;
	let playing = false;
	let ready = false;

	const rocket = (at: number, kind: Kind, power = 1): Rocket => {
		const places = PLACES[banner ? "banner" : "page"];
		const x = between(pick(places));
		const tones = x < 0.5 ? WARM : COOL;
		return {
			at,
			color: pick(night ? tones : DAY),
			kind,
			power,
			x: x * ratio,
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
				x: ratio * (banner ? 0.82 : 0.86),
				y: banner ? 0.32 : 0.18,
			}
		);
		nextVolley = from + between(VOLLEY);
		nextCalm = from + count * 0.24 + between(CALM);
	};

	const burst = (one: Rocket) => {
		const some = one.kind === "planet" ? 84 : 62;
		// By day each one draws a line of smoke, so fewer do.
		const many = some * (banner || touch ? 0.65 : 1) * (night ? 1 : 0.42);
		const reach = (banner ? 0.62 : 0.36) * one.power;
		sparks.push(...sparksOf(one, { many, night, reach }));
		if (night) {
			halos.push(haloOf(one, reach));
		}
		const side = one.x < ratio / 2 ? 0 : 1;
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
		if (night) {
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
		const done = (clock - one.at) / CLIMB;
		if (done < 0) {
			return;
		}
		// It slows down on its way up, from behind the hill.
		const height = 0.75 - (0.75 - one.y) * (1 - (1 - done) ** 2);
		by.globalAlpha = 0.75 * (1 - done * 0.6);
		by.strokeStyle = night ? "#ffe2ab" : "#ffffff";
		by.lineWidth = Math.max(1, tall * (banner ? 0.007 : 0.0024));
		by.beginPath();
		by.moveTo(one.x * tall, height * tall);
		by.lineTo(one.x * tall, (height + 0.05 * (1 - done)) * tall);
		by.stroke();
	};

	const fit = () => {
		if (!canvas) {
			return;
		}
		const sharp = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 1.25);
		const wide = Math.min(1600, Math.round(canvas.clientWidth * sharp));
		const tall = Math.round((wide * canvas.clientHeight) / canvas.clientWidth);
		if (wide > 0 && tall > 0 && canvas.width !== wide) {
			canvas.width = wide;
			canvas.height = tall;
		}
		ratio = canvas.width / canvas.height;
	};

	const move = (dt: number) => {
		if (clock > nextVolley) {
			volley(clock);
		} else if (clock > nextCalm) {
			rockets.push(rocket(clock, pick<Kind>(["peony", "willow", "ring"])));
			nextCalm = clock + between(CALM);
		}
		for (const one of rockets.filter((r) => clock - r.at >= CLIMB)) {
			burst(one);
		}
		rockets = rockets.filter((r) => clock - r.at < CLIMB);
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
		const ease = 1 - Math.exp(-5 * dt);
		now.x += (aim.x - now.x) * ease;
		now.y += (aim.y - now.y) * ease;
		for (const side of [0, 1]) {
			const light = (glow[side] ?? 0) * Math.exp(-3.4 * dt);
			glow[side] = light < 0.01 ? 0 : light;
		}
	};

	const draw = () => {
		root.style.setProperty("--living-x", now.x.toFixed(4));
		root.style.setProperty("--living-y", now.y.toFixed(4));
		for (const [side, light] of lights.entries()) {
			light?.style.setProperty(
				"opacity",
				((glow[side] ?? 0) * (night ? 1 : 0.35)).toFixed(3)
			);
		}
		if (!(pen && canvas)) {
			return;
		}
		pen.globalAlpha = 1;
		pen.clearRect(0, 0, canvas.width, canvas.height);
		pen.globalCompositeOperation = night ? "lighter" : "source-over";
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
		sparks.length > 0 ||
		rockets.length > 0 ||
		glow.some((light) => light > 0) ||
		Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) > 0.002;

	const wake = () => {
		if (!(playing && ready) || frame) {
			return;
		}
		if (nap) {
			window.clearTimeout(nap);
			// The time slept counts, so the next rocket is not late.
			clock += Math.min(6, (performance.now() - last) / 1000);
			nap = 0;
		}
		last = performance.now();
		frame = requestAnimationFrame(tick);
	};

	function tick(at: number) {
		frame = 0;
		const dt = Math.min(0.05, Math.max(0, (at - last) / 1000));
		last = at;
		clock += dt;
		night = isNight();
		move(dt);
		draw();
		if (moving()) {
			frame = requestAnimationFrame(tick);
			return;
		}
		last = performance.now();
		const wait = Math.min(nextCalm, nextVolley) - clock;
		nap = window.setTimeout(wake, Math.max(50, wait * 1000 + 20));
	}

	const onPointer = (event: PointerEvent) => {
		if (event.pointerType === "touch") {
			return;
		}
		aim.x = (event.clientX / window.innerWidth) * 2 - 1;
		aim.y = (event.clientY / window.innerHeight) * 2 - 1;
		wake();
	};
	const onScroll = () => {
		const box = root.getBoundingClientRect();
		const middle = (box.top + box.height / 2) / window.innerHeight;
		aim.y = Math.max(-1, Math.min(1, middle * 2 - 1));
		wake();
	};
	const resize = new ResizeObserver(fit);

	const open = async () => {
		await pictures(root.querySelectorAll(".theme-layer"));
		ready = true;
		fit();
		root.dataset.ready = "";
		volley(MIDNIGHT - CLIMB);
		wake();
	};

	return {
		pause: () => {
			playing = false;
			window.cancelAnimationFrame(frame);
			window.clearTimeout(nap);
			frame = 0;
			nap = 0;
			resize.disconnect();
			window.removeEventListener("pointermove", onPointer);
			window.removeEventListener("scroll", onScroll, true);
		},
		play: () => {
			playing = true;
			if (canvas) {
				resize.observe(canvas);
			}
			window.addEventListener("pointermove", onPointer, { passive: true });
			if (touch) {
				window.addEventListener("scroll", onScroll, {
					capture: true,
					passive: true,
				});
			}
			if (opened) {
				wake();
			} else {
				opened = true;
				// The still picture stays when a layer cannot load.
				open().catch(() => undefined);
			}
		},
	};
}
