// The wreck of Carrier Down (#1836), an act of living-stage.ts: when the
// profile opens the ship settles in the dust and its lights stutter on. Then
// smoke leans with the wind, embers climb and the windows fail and come back.
// Now and then sparks fall from the hull; sometimes a blast goes off inside,
// a plate slides down the hull and money flies.
import {
	artOf,
	between,
	type Cell,
	lightsOf,
	motes,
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

/** Where things are in one view, in the pixels its layers are drawn at. */
interface View {
	/** Where the bills blow across the picture. */
	bills: { across: Range; high: Range };
	/** The burning places of the hull. */
	fires: readonly Spot[];
	/** Where sparks fall from and the plate breaks off. */
	hull: Spot;
	tall: number;
	/** The size of a cloud of smoke. */
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		bills: { across: [500, 1700], high: [90, 330] },
		fires: [
			[861, 330],
			[1032, 322],
			[1108, 318],
		],
		hull: [955, 262],
		tall: 432,
		wide: 210,
	},
	page: {
		bills: { across: [1700, 2040], high: [260, 1000] },
		fires: [
			[1695, 545],
			[1835, 545],
			[1964, 548],
		],
		hull: [1842, 452],
		tall: 1296,
		wide: 290,
	},
};

/** The small pictures (cast-day, cast-night). */
const PLATE: Cell = [0, 0, 160, 120];
const BILL: Cell = [160, 0, 160, 120];
const row = (y: number): readonly Cell[] =>
	[0, 192, 384, 576].map((x) => [x, y, 192, 192] as const);
const SMOKE = row(0);
/** The same smoke with fire below it. */
const BURNING = row(192);

const SETTLES = 1.8;
const SMALL = [12, 20] as const;
const BIG = [45, 70] as const;
/** Seconds the plate slides, and until it is back on the hull. */
const SLIDE = 1.5;
/** What moves with the ship. */
const SHIP = ["ship", "fire", "windows", "blast"];

interface Cloud {
	born: number;
	by: Spot;
	cell: Cell;
	from: Spot;
	life: number;
	power: number;
	sheet: "dust" | "smoke";
	turn: number;
	wide: number;
}

interface Bill {
	born: number;
	by: Spot;
	from: Spot;
	life: number;
	turn: number;
	wide: number;
}

/** The act's own pictures, by day or by night. */
export function carrierArt(night: boolean) {
	const mode = night ? "night" : "day";
	return {
		cast: `/themes/carrier-down/cast-${mode}.webp`,
		dust: "/themes/carrier-down/dust.webp",
		smoke: `/themes/carrier-down/smoke-${mode}.webp`,
	};
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { bills: blown, fires, hull, wide } = view;
	const few = banner || stage.touch;
	const art = artOf(stage, carrierArt);
	const lights = lightsOf(root, ["fire", "windows", "blast"]);
	const ship = SHIP.flatMap((name) => [
		...root.querySelectorAll<HTMLElement>(`.theme-layer--${name}`),
	]);
	const smoke = repeat(few ? [0.5, 0.7] : [0.28, 0.42], 0);
	const falls = repeat(SMALL, 7);
	const blasts = repeat(BIG, 20);
	const fails = repeat([2.5, 9], 4);
	const embers = motes({
		by: () => [between([0.2, 0.9]) * wide, between([-1.6, -0.7]) * wide],
		colour: "#ff8a3a",
		every: few ? [0.3, 0.6] : [0.12, 0.3],
		from: () => {
			const [x, y] = pick(fires);
			return [x + between([-0.15, 0.15]) * wide, y];
		},
		life: [2.5, 5],
		sway: wide * 0.05,
		wide: [wide * 0.015, wide * 0.045],
	});
	const sparks = motes({
		by: () => [between([-0.25, 0.25]) * wide, between([0.25, 0.7]) * wide],
		colour: "#ffd08a",
		// Only when they fall.
		every: [1e9, 1e9],
		from: () => [
			hull[0] + between([-0.08, 0.08]) * wide,
			hull[1] + between([-0.03, 0.03]) * wide,
		],
		life: [0.5, 1.3],
		sway: 0,
		wide: [wide * 0.012, wide * 0.035],
	});
	let clouds: Cloud[] = [];
	let bills: Bill[] = [];
	/** When the hull last blew up, and when the windows last failed. */
	let blew = Number.NEGATIVE_INFINITY;
	let failed = { at: 0.6, long: 0.9 };

	const cloud = (
		one: Pick<Cloud, "by" | "from" | "life" | "power" | "wide">,
		cells = SMOKE,
		sheet: Cloud["sheet"] = "smoke"
	) => {
		clouds.push({
			...one,
			born: stage.clock,
			cell: pick(cells),
			sheet,
			turn: Math.random() * 6.3,
		});
	};

	/** Dust rolls out to both sides from under the ship. */
	const rollDust = (count: number, power: number) => {
		const [left, , right] = fires as readonly [Spot, Spot, Spot];
		for (let i = 0; i < count; i += 1) {
			const at = i / Math.max(1, count - 1);
			cloud(
				{
					by: [(at - 0.5) * 1.6 * wide, between([-0.15, 0.02]) * wide],
					from: [left[0] + (right[0] - left[0]) * at, left[1] + 0.12 * wide],
					life: between([2.4, 4]),
					power,
					wide: between([0.6, 1]) * wide,
				},
				SMOKE,
				"dust"
			);
		}
	};

	const blowUp = (clock: number) => {
		blew = clock;
		falls.hold(clock, 12);
		sparks.burst(clock, few ? 14 : 26);
		embers.burst(clock, few ? 8 : 16);
		rollDust(few ? 4 : 7, 0.5);
		for (let i = 0; i < 3; i += 1) {
			cloud(
				{
					by: [between([0.1, 0.5]) * wide, between([-1, -0.6]) * wide],
					from: hull,
					life: between([2.2, 3.4]),
					power: 0.9,
					wide: between([0.7, 1]) * wide,
				},
				BURNING
			);
		}
		const count = few ? 9 : 16;
		for (let i = 0; i < count; i += 1) {
			bills.push({
				born: clock + 0.5 + Math.random() * 2,
				by: [between([0.4, 1.4]) * wide, between([0.4, 1.2]) * wide],
				from: [between(blown.across), between(blown.high)],
				life: between([3, 5]),
				turn: Math.random() * 6.3,
				wide: between([0.09, 0.15]) * wide,
			});
		}
	};

	/** The ship sinks the last bit into the sand, and a little at each blast. */
	const settle = () => {
		const { clock } = stage;
		const high = 1 - soft(clock / SETTLES);
		const age = clock - blew;
		const drop = age < 8 ? 4 * swell(age, 8, 0.18, 5) : 0;
		const move =
			high > 0 || drop > 0
				? `translate3d(0, ${(drop - high * 14).toFixed(2)}px, 0) rotate(${(high * -0.9).toFixed(3)}deg)`
				: "";
		for (const layer of ship) {
			layer.style.setProperty("transform", move);
		}
	};

	const shine = () => {
		const { clock } = stage;
		const burn = 0.8 + 0.12 * Math.sin(clock * 7.1) * Math.sin(clock * 3.3);
		const age = clock - failed.at;
		// Off and on without a pattern while they fail.
		const off = age > 0 && age < failed.long && Math.sin(age * 31) > -0.2;
		const windows = off ? 0.25 : 0.95;
		const blast = clock - blew;
		const flash =
			swell(blast, 1.6, 0.08, 1.4) * (0.8 + 0.2 * Math.sin(blast * 40));
		lights([
			soft(clock / 1.2) * (burn + 0.2 * flash),
			clock < 0.6 ? 0 : windows,
			flash,
		]);
	};

	const drawPlate = (pen: CanvasRenderingContext2D, cast: HTMLImageElement) => {
		const age = stage.clock - blew - 0.25;
		if (age < 0 || age > 6) {
			return;
		}
		const gone = Math.min(1, age / SLIDE) ** 1.8;
		stamp(pen, cast, PLATE, {
			alpha: swell(age, 6, 0.05, 1.5),
			turn: -0.3 + gone * 1.5,
			wide: wide * 0.24,
			x: hull[0] - wide * 0.3 * gone,
			y: hull[1] + ((fires[0]?.[1] ?? hull[1]) - hull[1]) * gone,
		});
	};

	return present(root, stage, {
		draw: () => {
			const { clock } = stage;
			shine();
			settle();
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			for (const one of clouds) {
				const age = clock - one.born;
				const gone = age / one.life;
				stamp(pen, pictures[one.sheet], one.cell, {
					alpha: swell(age, one.life, 0.6, one.life * 0.6) * one.power,
					turn: one.turn + age * 0.08,
					wide: one.wide * (0.35 + 0.65 * Math.sqrt(gone)),
					x: one.from[0] + one.by[0] * gone ** 1.2,
					y: one.from[1] + one.by[1] * gone,
				});
			}
			drawPlate(pen, pictures.cast);
			embers.draw(pen, clock, stage.night ? 1 : 0.7);
			sparks.draw(pen, clock, 1);
			for (const one of bills) {
				const age = clock - one.born;
				if (age <= 0) {
					continue;
				}
				const gone = age / one.life;
				stamp(pen, pictures.cast, BILL, {
					alpha: swell(age, one.life, 0.3, 1),
					flat: Math.cos(age * 5 + one.turn),
					turn: one.turn + Math.sin(age * 2.2) * 0.7,
					wide: one.wide,
					x: one.from[0] + one.by[0] * gone + Math.sin(age * 3) * wide * 0.05,
					y: one.from[1] + one.by[1] * gone,
				});
			}
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			embers.move(clock);
			sparks.move(clock);
			if (smoke.due(clock)) {
				const from = pick(fires);
				const burning = Math.random() < 0.3;
				cloud(
					{
						by: [between([0.5, 1.1]) * wide, between([-1.9, -1.3]) * wide],
						from,
						life: burning ? between([2.5, 3.5]) : between([5, 8]),
						power: stage.night ? 0.75 : 0.6,
						wide: between([0.7, 1.1]) * wide,
					},
					burning ? BURNING : SMOKE
				);
			}
			if (fails.due(clock)) {
				failed = { at: clock, long: between([0.2, 1.1]) };
			}
			if (falls.due(clock)) {
				sparks.burst(clock, few ? 10 : 18);
			}
			if (blasts.due(clock)) {
				blowUp(clock);
			}
			clouds = clouds.filter(({ born, life }) => clock - born < life);
			bills = bills.filter(({ born, life }) => clock - born < life);
		},
		open: () => rollDust(few ? 5 : 8, 0.7),
		// Smoke is slow: some pictures each second are enough.
		rest: () =>
			stage.clock < 4 || stage.clock - blew < 8 || bills.length > 0 ? 0 : 0.03,
	});
}
