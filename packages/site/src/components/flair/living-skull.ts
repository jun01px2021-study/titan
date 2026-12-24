// The skull of Skull Island (#1782), an act of living-stage.ts: when the
// profile opens its eyes and its mouth light up one after another, then the
// green light breathes and sparks rise. Now and then bats leave the mouth, and
// sometimes a portal opens between the teeth: spell pages and ghosts blow out.
import {
	artOf,
	between,
	type Cell,
	lightsOf,
	motes,
	repeat,
	type Spot,
	soft,
	stamp,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** Where the mouth is in one view, in the pixels its layers are drawn at. */
interface View {
	/** How high the bats cross the picture. */
	high: number;
	mouth: Spot;
	/** The height of the layers. */
	tall: number;
	/** From one corner of the mouth to the other. */
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: { high: 70, mouth: [925, 276], tall: 432, wide: 130 },
	page: { high: 62, mouth: [1747, 703], tall: 1296, wide: 180 },
};

/** The small pictures (cast-day, cast-night). */
const GHOST: Cell = [0, 0, 160, 160];
const PAGE: Cell = [160, 0, 160, 160];
const BAT: Cell = [320, 0, 160, 160];
const RING: Cell = [0, 0, 320, 320];

const GREEN = "#7cff5a";
/** When the left eye, the right eye and the mouth light up. */
const LIGHTS_UP = [0.4, 0.95, 1.5] as const;
/** Seconds of one breath of the light. */
const BREATH = 6;
const SMALL = [12, 20] as const;
const BIG = [45, 70] as const;
/** The portal: seconds until it is open, until it shuts, and how fast. */
const OPEN = 0.8;
const SHUTS = 4.6;
const SNAP = 0.22;
/** The eyes flare before it opens. */
const FLARE = 0.9;

/** Something that comes out of the mouth. */
interface Flyer {
	born: number;
	/** How far it goes, in widths of the mouth. */
	by: Spot;
	cell: Cell;
	life: number;
	turn: number;
	wide: number;
}

/** The act's own pictures, by day or by night. */
export function skullArt(night: boolean) {
	return {
		cast: `/themes/skull-island/cast-${night ? "night" : "day"}.webp`,
		portal: "/themes/skull-island/portal.webp",
	};
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { mouth, wide } = view;
	const few = banner || stage.touch;
	const art = artOf(stage, skullArt);
	const lights = lightsOf(root, ["eye-a", "eye-b", "mouth"]);
	const bats = repeat(SMALL, 7);
	const portals = repeat(BIG, 22);
	const sparks = motes({
		by: () => [between([-0.5, 0.35]) * wide, between([-2.2, -1]) * wide],
		colour: GREEN,
		every: few ? [0.3, 0.7] : [0.15, 0.4],
		from: () => [
			mouth[0] + between([-0.4, 0.4]) * wide,
			mouth[1] + between([-0.1, 0.15]) * wide,
		],
		life: [2.5, 5],
		sway: wide * 0.05,
		wide: [wide * 0.03, wide * 0.09],
	});
	let flyers: Flyer[] = [];
	/** When the eyes flare; the portal opens a moment later. */
	let flared = Number.NEGATIVE_INFINITY;

	const sendBats = (clock: number) => {
		const count = few ? 6 : 10;
		// All the way across, over the top of the page.
		const across = -(mouth[0] + wide) / wide;
		for (let i = 0; i < count; i += 1) {
			flyers.push({
				born: clock + i * 0.13 + Math.random() * 0.2,
				by: [across, (view.high - mouth[1]) / wide + between([-0.25, 0.25])],
				cell: BAT,
				life: between([6.5, 8.5]),
				turn: Math.random() * 6.3,
				wide: between([0.2, 0.36]) * wide,
			});
		}
	};

	const openPortal = (clock: number) => {
		flared = clock;
		const from = clock + FLARE + OPEN * 0.6;
		const time = SHUTS - OPEN;
		const pages = few ? 9 : 16;
		for (let i = 0; i < pages; i += 1) {
			flyers.push({
				born: from + (i / pages) * time,
				by: [between([-2.6, 1.6]), between([-2.6, -0.2])],
				cell: PAGE,
				life: between([2.6, 4.4]),
				turn: Math.random() * 6.3,
				wide: between([0.16, 0.3]) * wide,
			});
		}
		for (const [i, side] of [-1.9, 0.9, -0.7].entries()) {
			flyers.push({
				born: from + 0.3 + i * 1.1,
				by: [side, between([-2.7, -1.8])],
				cell: GHOST,
				life: between([4, 5]),
				turn: Math.random() * 6.3,
				wide: between([0.55, 0.75]) * wide,
			});
		}
		// Bats and portal never come together.
		bats.hold(clock, 14);
	};

	/** How wide the portal is open, 0 to 1. */
	const opened = () => {
		const age = stage.clock - flared - FLARE;
		return age < SHUTS ? soft(age / OPEN) : 1 - soft((age - SHUTS) / SNAP);
	};
	const flare = () =>
		swell(stage.clock - flared, FLARE + SHUTS + 0.8, FLARE * 0.6, 0.9);

	const shine = () => {
		const { clock } = stage;
		const breath = 0.68 + 0.12 * Math.sin((clock / BREATH) * 2 * Math.PI);
		const level = breath + (1 - breath) * flare();
		lights(
			LIGHTS_UP.map((at) => {
				const age = clock - at;
				// It catches like a flame: up, down a little, and up again.
				const caught = soft(age / 0.5) * (1 + 0.45 * swell(age, 1.1, 0.35));
				return caught * level;
			})
		);
	};

	const drawPortal = (
		pen: CanvasRenderingContext2D,
		ring: HTMLImageElement
	) => {
		const size = opened() * wide * 1.15;
		if (size < 1) {
			return;
		}
		const turn = stage.clock * 1.9;
		const at = { flat: 0.86, x: mouth[0], y: mouth[1] };
		stamp(pen, ring, RING, { ...at, turn, wide: size });
		stamp(pen, ring, RING, {
			...at,
			alpha: 0.55,
			turn: -turn * 0.7,
			wide: size * 0.82,
		});
	};

	const drawFlyer = (
		pen: CanvasRenderingContext2D,
		cast: HTMLImageElement,
		one: Flyer
	) => {
		const age = stage.clock - one.born;
		if (age <= 0) {
			return;
		}
		const { by, cell, life, turn } = one;
		const gone = age / life;
		const grown = soft(age / 0.7);
		const place = (x: number, y: number) => ({
			wide: one.wide * (0.25 + 0.75 * grown),
			x: mouth[0] + x * wide,
			y: mouth[1] + y * wide,
		});
		if (cell === BAT) {
			// Up out of the mouth at once, then straight across.
			const climb = 1 - Math.exp(-age * 1.3);
			const bob = Math.sin(age * 3.1 + turn) * 0.13;
			stamp(pen, cast, cell, {
				...place(by[0] * gone ** 1.25, by[1] * climb + bob),
				alpha: grown,
				flat: 0.62 + 0.38 * Math.sin(age * 24 + turn),
				turn: Math.sin(age * 2 + turn) * 0.2,
			});
			return;
		}
		const out = 1 - Math.exp(-age * 1.4);
		const fade = swell(age, life, 0.25, life * 0.4);
		if (cell === GHOST) {
			stamp(pen, cast, cell, {
				...place(by[0] * out + Math.sin(age * 1.6 + turn) * 0.12, by[1] * gone),
				alpha: fade * 0.8,
				flat: by[0] < 0 ? 1 : -1,
				turn: Math.sin(age * 1.3 + turn) * 0.16,
			});
			return;
		}
		// Pages are blown out, then they sink while they tumble.
		stamp(pen, cast, cell, {
			...place(by[0] * out, by[1] * out + 0.09 * age * age),
			alpha: fade,
			flat: Math.cos(age * 4.2 + turn),
			turn: turn + age * 1.1,
		});
	};

	return present(root, stage, {
		draw: () => {
			shine();
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			drawPortal(pen, pictures.portal);
			sparks.draw(pen, stage.clock, stage.night ? 1 : 0.7);
			for (const one of flyers) {
				drawFlyer(pen, pictures.cast, one);
			}
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			if (clock > LIGHTS_UP[2]) {
				sparks.move(clock);
			}
			if (portals.due(clock)) {
				openPortal(clock);
			}
			if (bats.due(clock)) {
				sendBats(clock);
			}
			flyers = flyers.filter(({ born, life }) => clock - born < life);
		},
		open: () => undefined,
		// Light and sparks are slow: some pictures each second are enough.
		rest: () =>
			stage.clock < 3 || flyers.length > 0 || flare() > 0 ? 0 : 0.03,
	});
}
