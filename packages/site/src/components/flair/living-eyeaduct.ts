// The sky over Eyeaduct (#1836), an act of living-stage.ts. By night Monoculus
// comes out of a portal, hangs over the bridge and looks around. Now and then
// it squints, the portal opens behind it, and it shoots an eye that lights up
// what it hits. By day it hangs tired in the mist and nods off; when the sun
// comes through it opens its eye. The pictures are drawn by tools/theme-art.
import {
	AWAKE,
	type EyeView,
	eyeOf,
	GLANCES,
	mistOf,
	NOD,
	portalOf,
	RAGE,
	rocketOf,
	SHOT,
	TIRED,
	WIDE_OPEN,
} from "./living-eyeaduct-cast";
import {
	artOf,
	between,
	DOT,
	dotOf,
	lightsOf,
	motes,
	part,
	pick,
	type Range,
	repeat,
	soft,
	stamp,
	swell,
	wipe,
} from "./living-parts";
import { smokeOf } from "./living-siege-cast";
import { createStage, type LivingShow, present } from "./living-stage";

type Pen = CanvasRenderingContext2D;

/** In pixels of the layers (`hangs` and `way_of` in tools/theme-art/arts). */
const VIEWS: Readonly<Record<"banner" | "page", EyeView>> = {
	banner: {
		bow: [728, 28],
		burst: [363, 151],
		eye: [1092, 157],
		size: 287,
		tall: 432,
		wide: 1728,
	},
	page: {
		bow: [1988, 550],
		burst: [1780, 879],
		eye: [1794, 388],
		size: 463,
		tall: 1296,
		wide: 2073,
	},
};

/** Seconds: when it comes out of the portal, and when that closes. */
const OUT = 0.35;
const SHUT = 2.6;
const GLANCE: Range = [2.5, 6];
const SHOTS: Range = [16, 26];
/** By day: when it nods off, and when the sun comes through. */
const NODS: Range = [9, 16];
const SUNS: Range = [24, 38];
const SUN = 9;

/** The act's own pictures, by day or by night. */
export const eyeaductArt = (night: boolean) => {
	const path = "/themes/eyeaduct/";
	const mode = night ? "night" : "day";
	return {
		eye: `${path}eye-${mode}.webp`,
		mist: `${path}mist-${mode}.webp`,
		portal: `${path}portal.webp`,
		rocket: `${path}rocket.webp`,
		smoke: `${path}smoke.webp`,
	};
};

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { size } = view;
	const few = banner || stage.touch;
	const art = artOf(stage, eyeaductArt);
	const lights = lightsOf(root, ["flash-1", "flash-2"]);
	const portal = portalOf(view);
	const rocket = rocketOf(view);
	const mist = smokeOf();
	const smoke = smokeOf();
	const glow = dotOf("#8effa8");
	const eyes = { day: eyeOf(TIRED), night: eyeOf(WIDE_OPEN) };
	const drifts = repeat(few ? [2.6, 4] : [1.6, 2.8], 0);
	const glances = repeat(GLANCE, SHUT + 1);
	const shots = repeat(SHOTS, 5.5);
	const nods = repeat(NODS, 13);
	const suns = repeat(SUNS, 3);
	const sparks = motes({
		by: () => [between([-0.8, 0.8]) * size, between([-0.5, 0.7]) * size],
		colour: "#a6ff9c",
		// Only where a rocket hits.
		every: [1e9, 1e9],
		from: () => view.burst,
		life: [0.6, 1.5],
		sway: size * 0.02,
		wide: [size * 0.03, size * 0.1],
	});
	/** When the rocket leaves, when the eye wakes, since when the sun is out. */
	let fires = Number.POSITIVE_INFINITY;
	let wakes = Number.POSITIVE_INFINITY;
	let sun = Number.NEGATIVE_INFINITY;
	let kick = 0;

	const eye = () => (stage.night ? eyes.night : eyes.day);

	const shoot = () => {
		const { clock } = stage;
		if (clock > SHUT && clock < fires && !rocket.busy(clock)) {
			portal.set(fires < Number.POSITIVE_INFINITY ? 1 : 0);
		}
		if (clock >= fires) {
			fires = Number.POSITIVE_INFINITY;
			rocket.shoot(clock);
			kick = 1;
		}
		if (rocket.hits(clock)) {
			sparks.burst(clock, few ? 14 : 24);
			for (let i = 0; i < 6; i += 1) {
				smoke.add(clock, {
					by: [between([-0.7, 0.7]) * size, between([-0.6, 0.1]) * size],
					from: view.burst,
					life: between([1.6, 3.2]),
					power: 0.6,
					wide: between([0.5, 0.95]) * size,
				});
			}
		}
	};

	const byNight = () => {
		const { clock } = stage;
		shoot();
		if (!eyes.night.done()) {
			return;
		}
		if (shots.due(clock)) {
			eyes.night.play(RAGE);
			fires = clock + SHOT;
			glances.hold(clock, 6);
		} else if (glances.due(clock)) {
			eyes.night.play(pick(GLANCES));
		}
	};

	const byDay = () => {
		const { clock } = stage;
		if (suns.due(clock)) {
			sun = clock;
			nods.hold(clock, 14);
			// The light reaches it before it opens its eye.
			wakes = clock + 1.6;
		}
		if (clock >= wakes) {
			wakes = Number.POSITIVE_INFINITY;
			eyes.day.play(AWAKE);
		} else if (eyes.day.done() && nods.due(clock)) {
			eyes.day.play(NOD);
		}
	};

	/** Where the eye is now: it bobs, comes out of its portal, and the shot
	 * throws it back. */
	const place = () => {
		const { clock, night } = stage;
		const calm = night ? 1 : 0.6;
		const back = kick * size * 0.09;
		const age = (clock - OUT) / 0.55;
		const pop = night ? soft(age) + 0.14 * Math.sin(part(age / 1.8) * 3.14) : 1;
		const breath = night ? 0 : 0.012 * Math.sin(clock * 0.9);
		return {
			turn: calm * 0.035 * Math.sin(clock * 0.53 + 1),
			wide: size * Math.max(0.01, pop + breath) * (1 + kick * 0.05),
			x: view.eye[0] + back + calm * size * 0.014 * Math.sin(clock * 0.41),
			y:
				view.eye[1] -
				back * 0.4 +
				calm * size * 0.03 * Math.sin(clock * 0.9 - 0.8),
		};
	};

	/** What is behind the eye by night. */
	const drawBehind = (pen: Pen, sheet: HTMLImageElement) => {
		const { clock } = stage;
		const { wide, x, y } = place();
		portal.draw(pen, clock, sheet);
		stamp(pen, glow, DOT, {
			alpha: 0.3 + 0.05 * Math.sin(clock * 1.3) + 0.3 * kick,
			wide: wide * 1.9,
			x,
			y,
		});
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const warm = swell(clock - sun, SUN, 2.2, 3);
			lights(
				night
					? [
							portal.open() * (0.85 + 0.15 * Math.sin(clock * 7)),
							rocket.light(clock),
						]
					: [warm, swell(clock - sun + 1.2, SUN, 2.2, 3)]
			);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			if (night) {
				drawBehind(pen, pictures.portal);
			}
			eye().draw(pen, pictures.eye, night, place());
			if (night) {
				rocket.draw(pen, clock, pictures.rocket);
				smoke.draw(pen, clock, pictures.smoke);
				sparks.draw(pen, clock, 1);
			}
			mist.draw(pen, clock, pictures.mist);
		},
		load: art.load,
		move: (dt) => {
			const { clock, night } = stage;
			if (night) {
				byNight();
			} else {
				byDay();
			}
			eye().move(dt);
			portal.move(dt);
			kick *= Math.exp(-2.6 * dt);
			if (drifts.due(clock)) {
				mist.add(clock, { ...mistOf(view), power: night ? 0.2 : 0.62 });
			}
			mist.move(clock);
			smoke.move(clock);
			sparks.move(clock);
		},
		open: () => {
			portal.set(1, 0.55);
			// The day starts with mist around it.
			for (let i = 0; i < 5; i += 1) {
				mist.add(-between([2, 6]), {
					...mistOf(view),
					power: stage.night ? 0.2 : 0.62,
				});
			}
		},
		// It always floats.
		rest: () => 0,
	});
}
