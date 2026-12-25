// Medic's Lab (#1836), an act of living-stage.ts. The Medic stands in his
// surgery among his doves: they sit on the lamp, the pipe and the cabinet, preen
// and look round, and now and then one flies across. When the flower on his
// table has wilted, he takes aim with the medigun and heals it. The pictures
// are drawn by tools/theme-art.
import { createDove, type Perch } from "./living-dovecote-cast";
import {
	beamAt,
	drawBeam,
	drawFlower,
	HEALING,
	healedAt,
	medicOf,
} from "./living-dovecote-medic";
import {
	artOf,
	between,
	lightsOf,
	motes,
	part,
	pick,
	repeat,
	soft,
	stutter,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

interface View {
	/** The edge of the table he stands behind, if there is one. */
	cut?: number;
	/** Where his feet are. */
	medic: Perch;
	/** The first ones are those a tablet shows. */
	perches: readonly Perch[];
	/** Where the flower's pot stands. */
	pot: Perch;
	tall: number;
	wide: number;
}

/** In pixels of the layers (`PERCHES` in tools/theme-art/scenes). */
const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		cut: 399.7,
		medic: [1021.7, 661.1, 2.82],
		perches: [
			[523.9, 76.9, 1.93],
			[1081.5, 107.3, 1.94],
			[694, 76.9, 1.93],
			[1370.3, 76.9, 1.93],
			[608.9, 76.9, 1.93],
		],
		pot: [699.9, 428, 3.42],
		tall: 432,
		wide: 1728,
	},
	page: {
		medic: [1884.6, 1148.5, 2.79],
		perches: [
			[998.8, 278, 4.71],
			[794.6, 509.1, 2.75],
			[1346.3, 552.3, 2.77],
			[673.6, 509.1, 2.75],
			[1756.8, 509.1, 2.75],
			[294.6, 845.7, 3.09],
			[316.2, 509.1, 2.75],
			[552.6, 509.1, 2.75],
		],
		pot: [1679.1, 1130.2, 3.13],
		tall: 1296,
		wide: 2073,
	},
};
/** How many of the page's perches a tablet shows. */
const MIDDLE = 4;

/** When the lamps come on. */
const SNAP = 0.5;
/** Seconds between two flights. */
const FLIGHTS = [13, 24] as const;
/** Seconds: the flower wilts, and then waits for the Medic. */
const WILT = 24;
const WAIT = [5, 12] as const;

/** The act's own pictures, by day or by night. */
export const dovecoteArt = (night: boolean) => {
	const path = "/themes/dovecote-surgery/";
	const mode = night ? "night" : "day";
	return {
		bloom: `${path}bloom-${mode}.webp`,
		doves: `${path}doves-${mode}.webp`,
		medic: `${path}medic-${mode}.webp`,
	};
};

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { pot } = view;
	const tablet = stage.touch && !banner;
	const perches = tablet ? view.perches.slice(0, MIDDLE) : view.perches;
	const art = artOf(stage, dovecoteArt);
	const lights = lightsOf(root, ["lamp-a", "lamp-b"]);
	const medic = medicOf(view.medic, view.cut);
	// Some perches stay free, or no dove could go anywhere.
	const doves = perches
		.slice(0, Math.ceil(perches.length * 0.7))
		.map((perch, i) =>
			createDove({ aside: 5, kind: i % 3 === 1 ? 1 : 0, perch })
		);
	const flights = repeat(FLIGHTS, 3);
	const spark = repeat([0.07, 0.16], 0);
	const dust = motes({
		by: () => [between([-8, 8]) * pot[2], between([-50, -20]) * pot[2]],
		colour: "#8fcbff",
		// Only while the beam heals.
		every: [1e9, 1e9],
		from: () => [
			pot[0] + between([-15, 15]) * pot[2],
			pot[1] - between([14, 44]) * pot[2],
		],
		life: [1.4, 2.8],
		sway: pot[2] * 2,
		wide: [pot[2] * 1.2, pot[2] * 3],
	});
	/** When he last took aim; the flower is half wilted at the start. */
	let healed = -HEALING - WILT * 0.5;
	let next = WILT * 0.5 + 3;

	const flowerAt = (age: number) =>
		age < HEALING ? healedAt(age) : 1 - soft((age - HEALING) / WILT);

	const send = (clock: number) => {
		const free = perches.filter(
			(perch) => !doves.some((dove) => dove.on() === perch)
		);
		const ready = doves.filter((dove) => !dove.busy(clock));
		if (free.length > 0 && ready.length > 0) {
			pick(ready).fly(clock, pick(free));
		}
	};

	const heal = (clock: number) => {
		if (clock > next) {
			healed = clock;
			next = clock + HEALING + WILT + between(WAIT);
			for (const dove of doves) {
				dove.watch(clock + between([0.4, 0.9]), pot[0]);
			}
		}
		if (beamAt(clock - healed) > 0.5 && spark.due(clock)) {
			dust.burst(clock, 1);
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const age = clock - healed;
			const life = flowerAt(age);
			const lamps = stutter(clock - SNAP);
			const power = beamAt(age) * (0.94 + 0.06 * Math.sin(clock * 11));
			lights([lamps, power]);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			const drawDoves = (flying: boolean) => {
				for (const dove of doves) {
					if (dove.flies() === flying) {
						dove.draw(pen, pictures.doves, clock);
					}
				}
			};
			drawDoves(false);
			medic.draw(pen, pictures.medic, age, clock);
			drawFlower(pen, pictures.bloom, pot, life);
			drawDoves(true);
			// Before the lamps are on, all of them are dark too.
			pen.globalCompositeOperation = "source-atop";
			pen.globalAlpha = part((night ? 0.62 : 0.25) * (1 - lamps));
			pen.fillStyle = "#120c12";
			pen.fillRect(-9, -9, view.wide + 18, view.tall + 18);
			pen.globalAlpha = 1;
			pen.globalCompositeOperation = "source-over";
			drawBeam(pen, medic.muzzle(age, clock), pot, { clock, life, power });
			dust.draw(pen, clock, 1);
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			dust.move(clock);
			for (const dove of doves) {
				dove.move(clock);
			}
			if (flights.due(clock)) {
				send(clock);
			}
			heal(clock);
		},
		open: () => undefined,
		// Between two flights only small things move.
		rest: () => {
			const { clock } = stage;
			const still =
				clock > SNAP + 1 &&
				clock - healed > HEALING + 2 &&
				!doves.some((dove) => dove.busy(clock));
			return still ? 0.08 : 0;
		},
	});
}
