// The rocket of Doomsday Launch (#1782), an act of living-stage.ts: it stands
// on its pad in the steam, takes off when the profile opens, goes up through
// the clouds, and after a while the next one comes up out of the silo. Its fire
// lights the bases and the clouds: layers with that light already drawn, faded
// in and out. Smoke is a set of pictures, each lit by the day or by the fire.
import { siteArt } from "@/lib/platform";

import {
	createStage,
	type LivingShow,
	pictureOf,
	present,
} from "./living-stage";

type Box = readonly [x: number, y: number, width: number, height: number];

/** Where things are in one view, in the pixels its layers are drawn at. */
interface Spot {
	/** The clouds it goes through: how far up, in rocket lengths. */
	cloud: number;
	/** The middle of the rocket where it leaves the silo. */
	foot: readonly [x: number, y: number];
	/** What stands in front of the rocket: the near side of the pad. */
	lip: Box;
	/** The rocket from its nose to the pad. */
	long: number;
	/** The rocket at rest, with the part of it that is in the silo. */
	rocket: Box;
	/** The height of the layers. */
	tall: number;
}

const SPOTS: Readonly<Record<"banner" | "page", Spot>> = {
	banner: {
		cloud: 1.62,
		foot: [1026.4, 399.3],
		lip: [949, 410, 156, 22],
		long: 228.6,
		rocket: [989.4, 169, 76.6, 371.9],
		tall: 432,
	},
	page: {
		cloud: 2.04,
		foot: [1896.3, 1130.5],
		lip: [1742, 1130, 311, 166],
		long: 456.6,
		rocket: [1815.3, 670.4, 166.3, 741.7],
		tall: 1296,
	},
};

/** A cloud of smoke or steam: it swells, drifts and thins out. */
interface Puff {
	born: number;
	/** Which of the drawn clouds it is. */
	cell: number;
	/** How far it rolls, in rocket lengths. */
	dx: number;
	dy: number;
	/** How brightly the fire lights it at first. */
	heat: number;
	life: number;
	size: number;
	strength: number;
	turn: number;
	x: number;
	y: number;
}

/** Seconds from the opening of the profile to the first ignition. */
const COUNTDOWN = 1.5;
/** Seconds the engine burns before the rocket leaves the pad. */
const HOLD = 1.1;
/** Seconds it takes to be out of the picture. */
const CLIMB = 2.8;
/** Seconds after ignition when the next rocket starts to come up. */
const NEXT = 11;
const RAISE = 5.5;
/** Seconds between two launches. */
const WAIT = [38, 55] as const;
/** Seconds between two puffs of steam at the pad. */
const STEAM = [0.35, 0.8] as const;
/** The smoke pictures: four clouds, and the same four lit by the fire. */
const CELLS = 4;
const FLAMES = 3;
const DRIFT = 0.05;

const between = ([from, to]: readonly [number, number]) =>
	from + Math.random() * (to - from);
const part = (value: number) => Math.min(1, Math.max(0, value));
const soft = (value: number) => part(value) ** 2 * (3 - 2 * part(value));

/** The act's own pictures of one view, by day or by night. */
export function launchArt(banner: boolean, night: boolean) {
	const path = "/themes/doomsday/";
	const view = banner ? "banner-" : "";
	const mode = night ? "night" : "day";
	return {
		flame: `${path}flame.webp`,
		lip: `${path}${view}lip.webp`,
		rocket: `${path}${view}rocket-${mode}.webp`,
		smoke: `${path}smoke-${mode}.webp`,
	};
}
type Art = Record<keyof ReturnType<typeof launchArt>, HTMLImageElement>;

async function loadArt(banner: boolean, night: boolean): Promise<Art> {
	const { flame, lip, rocket, smoke } = launchArt(banner, night);
	const [a, b, c, d] = await Promise.all(
		[flame, lip, rocket, smoke].map((path) => pictureOf(siteArt(path)))
	);
	return { flame: a, lip: b, rocket: c, smoke: d } as Art;
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const { canvas, pen, touch } = stage;
	const spot = SPOTS[banner ? "banner" : "page"];
	const lights = ["flash-1", "flash-2", "cloud-lit"].map((name) =>
		root.querySelector<HTMLElement>(`.theme-layer--${name}`)
	);
	const arts: { day?: Art; night?: Art } = {};
	const few = banner || touch;
	let puffs: Puff[] = [];
	/** When the engine lights; the rocket before it has long gone. */
	let ignition = Number.POSITIVE_INFINITY;
	let nextSteam = 0;
	let lit = true;

	const fetchArt = async () => {
		const mode = stage.night ? "night" : "day";
		arts[mode] ??= await loadArt(banner, stage.night);
	};

	/** How high the rocket is at a time after ignition, in rocket lengths. */
	const top = (spot.foot[1] / spot.long) * 1.35;
	const heightAt = (since: number) =>
		top * Math.max(0, (since - HOLD) / CLIMB) ** 2.3;
	/** When its tail is that high: the other way round. */
	const timeAt = (height: number) => HOLD + CLIMB * (height / top) ** (1 / 2.3);

	const puff = (born: number, more: Partial<Puff>): Puff => ({
		born,
		cell: Math.floor(Math.random() * CELLS),
		dx: 0,
		dy: 0,
		heat: 0,
		life: 4,
		size: 0.3,
		strength: 0.5,
		turn: Math.random() * 0.6 - 0.3,
		x: 0,
		y: 0,
		...more,
	});

	/** How far below the pad line its fire turns to smoke. */
	const tail =
		(spot.rocket[1] + spot.rocket[3] - spot.foot[1]) / spot.long + 0.3;

	/** All the smoke of one launch: around the pad, then up behind the tail. */
	const launch = (at: number) => {
		ignition = at;
		const around = few ? 20 : 34;
		const behind = few ? 26 : 46;
		const sky = spot.foot[1] / spot.long;
		for (let i = 0; i < around; i += 1) {
			const side = i % 2 === 0 ? 1 : -1;
			const far = Math.random();
			puffs.push(
				puff(at + 0.1 + (i / around) * (HOLD + 1.1), {
					dx: side * (0.12 + far * 1.15),
					dy: -0.05 - Math.random() * 0.3 * (1 - far * 0.6),
					heat: 1 - far * 0.35,
					life: 6 + Math.random() * 3.5,
					size: 0.6 + Math.random() * 0.5,
					strength: 0.95,
				})
			);
		}
		for (let i = 0; i < behind; i += 1) {
			const height = ((i + Math.random()) / behind) * sky;
			puffs.push(
				puff(at + timeAt(height + tail), {
					dx: (Math.random() - 0.5) * 0.3,
					dy: 0.12,
					heat: 1,
					life: 4 + Math.random() * 3,
					size: 0.28 + Math.random() * 0.34,
					strength: 0.9,
					y: -height,
				})
			);
		}
	};

	const steam = (at: number) => {
		const side = Math.random() < 0.5 ? -1 : 1;
		puffs.push(
			puff(at, {
				dx: side * (0.05 + Math.random() * 0.22),
				dy: -0.12 - Math.random() * 0.2,
				life: 3 + Math.random() * 1.6,
				size: 0.16 + Math.random() * 0.16,
				strength: 0.55,
				x: side * Math.random() * 0.26,
			})
		);
	};

	const move = () => {
		const { clock } = stage;
		if (!arts[stage.night ? "night" : "day"]) {
			// The viewer changed between light and dark.
			fetchArt().catch(() => undefined);
		}
		const since = clock - ignition;
		if (since > NEXT + RAISE) {
			launch(clock + between(WAIT));
		}
		const burns = since > 0 && since < NEXT;
		if (clock > nextSteam && !burns) {
			steam(clock);
			nextSteam = clock + between(STEAM);
		}
		puffs = puffs.filter(({ born, life }) => clock - born < life);
	};

	/** How far the rocket is above its place, in rocket lengths. */
	const lift = (since: number) => {
		if (since < NEXT) {
			return heightAt(since);
		}
		const { long, rocket } = spot;
		return -(rocket[3] / long) * (1 - soft((since - NEXT) / RAISE));
	};

	/** The light of the fire: on the pad, on the roofs and in the clouds. */
	const shine = (since: number) => {
		const height = heightAt(since);
		const burns = since > 0 && since < NEXT;
		const fire = burns ? soft(since / 0.5) : 0;
		const flicker = 0.9 + 0.1 * Math.sin(since * 31) * Math.sin(since * 13);
		const high = Math.max(0, height - spot.cloud);
		const levels = [
			fire * Math.exp(-height * 1.1),
			fire * soft(height / 1.2) * Math.exp(-high * 1.4),
			fire * soft((height + 1.1 - spot.cloud) / 0.9) * Math.exp(-high * 0.9),
		];
		lit = levels.some((level) => level > 0.004);
		const power = (stage.night ? 1 : 0.55) * flicker;
		for (const [i, layer] of lights.entries()) {
			layer?.style.setProperty(
				"opacity",
				((levels[i] ?? 0) * power).toFixed(3)
			);
		}
	};

	const drawRocket = (
		art: Art,
		since: number,
		by: CanvasRenderingContext2D
	) => {
		const [x, y, width, height] = spot.rocket;
		const up = lift(since);
		const burns = since > 0 && since < NEXT;
		if (up * spot.long > y + height * 2) {
			return;
		}
		// It shakes on the pad while the engine warms up.
		const shake = burns && up < 0.3 ? Math.sin(since * 74) * 0.9 : 0;
		const at = y - up * spot.long;
		const half = art.rocket.naturalWidth / 2;
		const tall = art.rocket.naturalHeight;
		by.drawImage(art.rocket, 0, 0, half, tall, x + shake, at, width, height);
		if (burns) {
			by.globalAlpha = soft(since / 0.4);
			by.drawImage(
				art.rocket,
				half,
				0,
				half,
				tall,
				x + shake,
				at,
				width,
				height
			);
			const wide = art.flame.naturalWidth / FLAMES;
			const long = spot.long * (0.62 + 0.1 * Math.sin(since * 47));
			const across = (long * wide) / art.flame.naturalHeight;
			by.drawImage(
				art.flame,
				(Math.floor(since * 24) % FLAMES) * wide,
				0,
				wide,
				art.flame.naturalHeight,
				x + width / 2 - across / 2 + shake,
				at + height * 0.985,
				across,
				long
			);
			by.globalAlpha = 1;
		}
		// The near side of the pad hides what is still in the silo.
		by.globalCompositeOperation = "destination-out";
		by.drawImage(art.lip, ...spot.lip);
		by.globalCompositeOperation = "source-over";
	};

	const drawPuff = (
		art: Art,
		one: Puff,
		by: CanvasRenderingContext2D,
		scale: number
	) => {
		const age = stage.clock - one.born;
		if (age <= 0) {
			return;
		}
		const gone = age / one.life;
		const roll = 1 - Math.exp(-age * 1.5);
		const [x, y] = spot.foot;
		const { long } = spot;
		const size = one.size * long * (0.35 + 1.05 * Math.sqrt(gone));
		const cell = art.smoke.naturalWidth / CELLS;
		by.setTransform(
			scale,
			0,
			0,
			scale,
			(x + (one.x + one.dx * roll + DRIFT * age) * long) * scale,
			(y + (one.y + one.dy * roll - DRIFT * 0.5 * age) * long) * scale
		);
		by.rotate(one.turn * (0.4 + gone));
		const show = one.strength * part(age / 0.25) * (1 - gone ** 1.5);
		const heat = one.heat * Math.exp(-age * 0.7);
		// The picture in plain light, then the one lit by the fire over it.
		const rows = [show * (1 - heat * 0.8), show * heat];
		for (const [row, alpha] of rows.entries()) {
			if (alpha > 0.01) {
				by.globalAlpha = alpha;
				by.drawImage(
					art.smoke,
					one.cell * cell,
					row * cell,
					cell,
					cell,
					-size / 2,
					-size / 2,
					size,
					size
				);
			}
		}
	};

	const draw = () => {
		const since = stage.clock - ignition;
		shine(since);
		root.toggleAttribute("data-alarm", since > -COUNTDOWN && since < 5);
		const art = arts[stage.night ? "night" : "day"];
		if (!(pen && canvas && art)) {
			return;
		}
		const scale = canvas.height / spot.tall;
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.globalAlpha = 1;
		pen.clearRect(0, 0, canvas.width, canvas.height);
		pen.setTransform(scale, 0, 0, scale, 0, 0);
		drawRocket(art, since, pen);
		for (const one of puffs) {
			drawPuff(art, one, pen, scale);
		}
	};

	const rising = () => {
		const since = stage.clock - ignition;
		return since > -0.1 && since < NEXT + RAISE;
	};

	return present(root, stage, {
		draw,
		load: fetchArt,
		move,
		open: () => launch(COUNTDOWN),
		// The steam is slow: it needs no more than some pictures each second.
		rest: () => (lit || rising() ? 0 : 0.03),
	});
}
