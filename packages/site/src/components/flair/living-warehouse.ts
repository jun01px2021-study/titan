// The Mann Co. warehouse (#1836), an act of living-stage.ts. By day the sun
// falls through high windows into dusty air, and clouds pass over it; by night
// lamps swing on long cables, and the light goes with them. Now and then a
// crate rattles, its lid flies up, light spills out, and a hat pops up and
// drops back in. The pictures are drawn by tools/theme-art.
import {
	artOf,
	between,
	lightsOf,
	motes,
	part,
	repeat,
	soft,
	stutter,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";
import {
	type Crate,
	drawCrate,
	drawLamp,
	HATS,
	type Lamp,
} from "./living-warehouse-cast";

interface WarehouseView {
	/** The nearest one last. */
	crates: readonly [c: Crate, b: Crate, a: Crate];
	/** The nearest one last. Of a lamp over the view only its light shows. */
	lamps: readonly Lamp[];
	/** Which crates open: the middle one is behind the cards of a page. */
	opens: readonly number[];
	tall: number;
	wide: number;
}

/** In pixels of the layers (spots.py and `lid_sheet` in tools/theme-art). */
const VIEWS: Readonly<Record<"banner" | "page", WarehouseView>> = {
	banner: {
		crates: [
			{
				box: [750, 134, 194, 160],
				middle: [851.5, 285.9],
				rim: [
					[757.5, 290.6],
					[935.7, 291],
				],
				row: 644,
				size: [178, 147],
				unit: 1.25,
			},
			{
				box: [1340, -46, 449, 348],
				middle: [1537.4, 284.8],
				rim: [
					[1354.4, 292.8],
					[1772.3, 296.8],
				],
				row: 324,
				size: [413, 320],
				unit: 2.51,
			},
			{
				box: [24, -8, 442, 352],
				middle: [253.3, 320.2],
				rim: [
					[38.8, 338.3],
					[450.7, 329],
				],
				row: 0,
				size: [407, 324],
				unit: 2.52,
			},
		],
		lamps: [
			{ low: [876.7, 0.5], top: [876.7, -169.9], unit: 0.64 },
			{ low: [879.6, -56.1], top: [879.5, -264.4], unit: 0.78 },
			{ low: [884.1, -145.5], top: [884, -413.3], unit: 1 },
			{ low: [892.3, -307.8], top: [892.1, -682.9], unit: 1.41 },
		],
		opens: [0, 2, 1],
		tall: 432,
		wide: 1728,
	},
	page: {
		crates: [
			{
				box: [909, 639, 195, 160],
				middle: [1011.6, 790.3],
				rim: [
					[916.8, 795.5],
					[1095.2, 796],
				],
				row: 678,
				size: [152, 125],
				unit: 1.24,
			},
			{
				box: [1547, 399, 617, 429],
				middle: [1802.9, 802.1],
				rim: [
					[1595.4, 813.4],
					[2138.8, 822.2],
				],
				row: 343,
				size: [481, 335],
				unit: 2.97,
			},
			{
				box: [-68, 443, 603, 440],
				middle: [281.9, 844.6],
				rim: [
					[-43.9, 875.7],
					[508.1, 856.9],
				],
				row: 0,
				size: [470, 343],
				unit: 2.99,
			},
		],
		lamps: [
			{ low: [1042.3, 523.8], top: [1042.2, 371.2], unit: 0.58 },
			{ low: [1043.7, 468.7], top: [1043.6, 280.5], unit: 0.72 },
			{ low: [1046, 378.5], top: [1045.8, 133], unit: 0.95 },
			{ low: [1050.4, 203.7], top: [1050.1, -148.8], unit: 1.39 },
			{ low: [1062.7, -278.8], top: [1061.4, -902.5], unit: 2.62 },
		],
		opens: [2, 1],
		tall: 1296,
		wide: 2073,
	},
};

/** The layers of light of the crates, in the order of `crates`. */
const GOLD = ["gold-c", "gold-b", "gold-a"];

/** Seconds between two crates, and from one's first rattle to its end. */
const WAIT = [3.5, 8] as const;
const LIFE = 4.1;
/** When the lid flies up, when the hat follows, how long it is in the air, and
 * when the lid falls. */
const OPEN = 0.95;
const POP = 1.1;
const AIR = 1.9;
const FALL = 3.05;
/** Units over the rim: where a hat lies, and how high it comes. */
const LIES = -52;
const HIGH = 72;

/** The act's own pictures, by day or by night. */
export const warehouseArt = (night: boolean) => {
	const path = "/themes/mann-co-warehouse/";
	const mode = night ? "night" : "day";
	return {
		"banner-lids": `${path}banner-lids-${mode}.webp`,
		beam: `${path}beam.webp`,
		cone: `${path}cone.webp`,
		hats: `${path}hats-${mode}.webp`,
		lamp: `${path}lamp-${mode}.webp`,
		lids: `${path}lids-${mode}.webp`,
	};
};

/** How far a lid is open, from 0 to 1: it rattles, flies up, and falls shut
 * with a small bounce. */
const openAt = (age: number) => {
	if (age < OPEN) {
		return age > 0.45 ? 0.16 * Math.abs(Math.sin(age * 17)) : 0;
	}
	if (age < FALL) {
		return soft((age - OPEN) / 0.28 + 0.2);
	}
	const down = (age - FALL) / 0.34;
	return down < 1 ? 1 - down ** 2 : 0.17 * Math.sin(part(down - 1) * Math.PI);
};

/** Where its hat is, and how it is tipped. */
const hatAt = (age: number) => {
	const gone = part((age - POP) / AIR);
	return {
		turn: 0.3 * Math.sin(gone * 9) * (1 - gone * 0.6),
		// It hangs in the air a little longer than it would.
		up: LIES + (HIGH - LIES) * Math.sin(gone * Math.PI) ** 0.75,
	};
};

/** How much sun comes in: a cloud passes now and then. */
const sunAt = (clock: number) =>
	0.35 +
	0.65 * soft(0.75 + Math.sin(clock * 0.23) + 0.4 * Math.sin(clock * 0.61));

/** From -1 to 1 and back, never twice as far. */
const swingAt = (clock: number) =>
	Math.sin(clock * 1.35) * (0.78 + 0.22 * Math.sin(clock * 0.17));

/** How bright the two lamps are by night, or the two patches of sun by day. */
const lightAt = (
	{ clock, night }: { clock: number; night: boolean },
	{ power, swing }: { power: number; swing: number }
) =>
	night
		? [power, (power * (1 - swing)) / 2]
		: [sunAt(clock), sunAt(clock + 2.5)];

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const few = banner || stage.touch;
	const art = artOf(stage, (night) => {
		const { "banner-lids": small, lids, ...others } = warehouseArt(night);
		return { ...others, lids: banner ? small : lids };
	});
	const lights = lightsOf(root, ["lamp-a", "lamp-b", ...GOLD]);
	const next = repeat(WAIT, 1.8);
	const flicker = repeat([16, 38]);
	/** The crate that opens now: which, since when, and with which hat. */
	let now:
		| { born: number; crate: number; hat: number; sparked?: boolean }
		| undefined;
	let turn = 0;
	let hat = Math.floor(Math.random() * HATS);
	let lit = 0.3;

	const dust = motes({
		by: () => [
			between([-0.05, 0.03]) * view.wide,
			between([0, 0.12]) * view.tall,
		],
		colour: "#fff0d0",
		every: few ? [0.3, 0.5] : [0.12, 0.22],
		from: () => [
			between([0.2, 0.86]) * view.wide,
			between([0.05, 0.85]) * view.tall,
		],
		life: [6, 12],
		sway: 7,
		wide: [2.5, 6],
	});
	const sparks = motes({
		by: () => {
			const unit = view.crates[now?.crate ?? 0]?.unit ?? 1;
			return [between([-46, 46]) * unit, between([-150, -50]) * unit];
		},
		colour: "#ffd368",
		// Only when a crate opens.
		every: [1e9, 1e9],
		from: () => {
			const { middle, unit } = view.crates[now?.crate ?? 0] ?? view.crates[0];
			return [middle[0] + between([-40, 40]) * unit, middle[1]];
		},
		life: [0.7, 1.9],
		sway: 3,
		wide: [3, 9],
	});

	const start = (clock: number) => {
		turn += 1;
		// Never the same hat twice in a row.
		hat = (hat + 1 + Math.floor(Math.random() * (HATS - 1))) % HATS;
		const crate = view.opens[turn % view.opens.length] ?? 0;
		now = { born: clock, crate, hat };
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const age = now ? clock - now.born : 0;
			const open = openAt(age);
			const gold = GOLD.map((_, i) => (i === now?.crate ? open : 0));
			const power = stutter(clock - lit);
			const swing = night ? swingAt(clock) : 0.05 * Math.sin(clock * 0.9);
			lights([...lightAt(stage, { power, swing }), ...gold]);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			for (const lamp of view.lamps) {
				drawLamp(pen, pictures, lamp, { power: night ? power : 0, swing });
			}
			dust.draw(pen, clock, night ? 0.25 : 0.2 + 0.5 * sunAt(clock));
			for (const [i, crate] of view.crates.entries()) {
				drawCrate(
					pen,
					pictures,
					crate,
					i === now?.crate ? { ...hatAt(age), hat: now.hat, open } : undefined
				);
			}
			sparks.draw(pen, clock, 1);
		},
		load: art.load,
		move: () => {
			const { clock, night } = stage;
			dust.move(clock);
			sparks.move(clock);
			if (night && flicker.due(clock)) {
				lit = clock;
			}
			if (!now) {
				if (next.due(clock)) {
					start(clock);
				}
				return;
			}
			const age = clock - now.born;
			if (age > OPEN && !now.sparked) {
				now.sparked = true;
				sparks.burst(clock, few ? 10 : 18);
			}
			if (age > LIFE) {
				now = undefined;
				next.hold(clock, WAIT[0]);
			}
		},
		open: () => undefined,
		// Between two crates only clouds and dust move by day, all slowly.
		rest: () => (now || stage.night ? 0 : 0.03),
	});
}
