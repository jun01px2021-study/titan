// Spy's Rainy Rooftop (#1836), an act of living-stage.ts. It rains on a roof
// over an old town: every drop leaves a ring on the wet floor, water drips from
// the chimneys and the windows of the town glow. Now and then far lightning
// lights everything, and for that moment two more figures stand on the roofs
// behind. The RED Spy is in living-rooftop-spy.ts, the pictures are drawn by
// tools/theme-art, and the rain is two layers that flyOf moves.
import {
	artOf,
	between,
	flyOf,
	lightsOf,
	part,
	pick,
	repeat,
	type Spot,
	soft,
	wipe,
} from "./living-parts";
import { createSpy, type Stand } from "./living-rooftop-spy";
import { createStage, type LivingShow, present } from "./living-stage";

interface RooftopView {
	/** The camera: pixels for one unit at one unit, and which way it looks. */
	lens: number;
	pitch: number;
	stands: readonly Stand[];
	tall: number;
	wide: number;
	yaw: number;
}

const VIEWS: Readonly<Record<"banner" | "page", RooftopView>> = {
	banner: {
		lens: 1005.7,
		pitch: 9.6,
		stands: [
			["right", [1.0354, 0.0743, -0.0793, 0.9236, 1289.2, 66.6]],
			["middle", [0.8381, 0.0171, -0.0161, 0.8328, 883.4, 71.7]],
		],
		tall: 432,
		wide: 1728,
		yaw: -3,
	},
	page: {
		lens: 1250.7,
		pitch: -4,
		stands: [
			["left", [1.2825, -0.093, -0.0383, 1.2013, 327.2, 775.9]],
			["right", [1.4214, 0.1194, 0.0512, 1.2609, 1635.1, 755.9]],
		],
		tall: 1296,
		wide: 2073,
		yaw: 0,
	},
};

/** The roof, in units: x goes away from the viewer, y to the left. */
const EYE = 90;
const FLOOR = { x: [205, 440], y: [-205, 205] } as const;
/** The chimneys: their front, and how far each reaches to the sides. */
const FRONT = 278;
const CHIMNEYS = [
	[-226, -118],
	[-80, -18],
	[104, 164],
] as const;
/** The edges water drips from: right to left, and how high. */
const EAVES = [
	[-74, -22, 112],
	[110, 158, 100],
] as const;
const FALL = 0.5;
const RING = 0.85;

/** Seconds between two flashes of far lightning, and how long one lasts. */
const FLASHES = [11, 23] as const;
const FLASH = 1.5;

/** The act's own pictures, by day or by night. */
export const rooftopArt = (night: boolean) => {
	const file = (place: string) =>
		`/themes/spy-rooftop/spy-${place}-${night ? "night" : "day"}.webp`;
	return { left: file("left"), middle: file("middle"), right: file("right") };
};

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Where a place of the roof is on the layers, and how large a unit is. */
function seen(view: RooftopView, x: number, y: number, z: number) {
	const [yaw, pitch] = [rad(view.yaw), rad(view.pitch)];
	const ahead = x * Math.cos(yaw) + y * Math.sin(yaw);
	const right = x * Math.sin(yaw) - y * Math.cos(yaw);
	const down = EYE - z;
	const far = ahead * Math.cos(pitch) + down * Math.sin(pitch);
	const low = down * Math.cos(pitch) - ahead * Math.sin(pitch);
	return {
		flat: EYE / Math.hypot(x, EYE),
		unit: view.lens / far,
		x: view.wide / 2 + (right * view.lens) / far,
		y: view.tall / 2 + (low * view.lens) / far,
	};
}

/** A chimney stands before this place of the floor. */
const hidden = (x: number, y: number) =>
	x > FRONT - 2 &&
	CHIMNEYS.some(([from, to]) => {
		const there = (y * FRONT) / x;
		return there > from && there < to;
	});

/** Rings of the rain on the wet floor, and drops from the chimneys. */
function waterOf(view: RooftopView, few: boolean) {
	const rain = repeat(few ? [0.05, 0.1] : [0.015, 0.045]);
	const drip = repeat([0.25, 0.7]);
	let drops: { born: number; from: Spot; to: Spot; y: number }[] = [];
	let rings: {
		born: number;
		flat: number;
		reach: number;
		x: number;
		y: number;
	}[] = [];
	const land = (born: number, x: number, y: number, wide: number) => {
		if (hidden(x, y)) {
			return;
		}
		const at = seen(view, x, y, 0);
		rings.push({
			born,
			flat: at.flat,
			reach: wide * at.unit,
			x: at.x,
			y: at.y,
		});
	};
	return {
		draw: (pen: CanvasRenderingContext2D, clock: number, night: boolean) => {
			pen.strokeStyle = night ? "#bcd0f2" : "#ffffff";
			pen.lineCap = "round";
			pen.lineWidth = view.tall / 700;
			for (const { born, from, to } of drops) {
				const gone = part((clock - born) / FALL) ** 2;
				const y = from[1] + (to[1] - from[1]) * gone;
				pen.globalAlpha = 0.7;
				pen.beginPath();
				pen.moveTo(from[0], y - 3 - gone * view.tall * 0.014);
				pen.lineTo(from[0], y);
				pen.stroke();
			}
			for (const { born, flat, reach, x, y } of rings) {
				const gone = part((clock - born) / RING);
				const size = reach * (0.15 + 0.85 * Math.sqrt(gone));
				pen.globalAlpha = (night ? 0.5 : 0.7) * (1 - gone) ** 1.4;
				pen.beginPath();
				pen.ellipse(x, y, size, size * flat, 0, 0, Math.PI * 2);
				pen.stroke();
			}
			pen.globalAlpha = 1;
		},
		move: (clock: number, power: number) => {
			if (rain.due(clock)) {
				for (let i = 0; i < (few ? 1 : 2); i += 1) {
					if (Math.random() < power) {
						const wide = between([1.4, 5]);
						land(clock, between(FLOOR.x), between(FLOOR.y), wide);
					}
				}
			}
			if (drip.due(clock)) {
				const [from, to, high] = pick(EAVES);
				const y = between([from, to]);
				const top = seen(view, FRONT, y, high);
				const foot = seen(view, FRONT, y, 0);
				drops.push({
					born: clock,
					from: [top.x, top.y],
					to: [foot.x, foot.y],
					y,
				});
			}
			for (const { born, y } of drops) {
				if (clock - born >= FALL) {
					land(clock, FRONT - 3, y, 3.4);
				}
			}
			drops = drops.filter(({ born }) => clock - born < FALL);
			rings = rings.filter(({ born }) => clock - born < RING);
		},
	};
}

/** Far lightning: it comes at once, sinks a little, and fades out slowly. */
const flashAt = (age: number) => {
	if (age < 0 || age > FLASH) {
		return 0;
	}
	const rise = part(age / 0.07);
	const dip = 0.35 * Math.exp(-(((age - 0.2) / 0.07) ** 2));
	return rise * (1 - dip) * (1 - soft((age - 0.35) / (FLASH - 0.35)));
};

/** By day clouds pass before the low sun, by night the lamps breathe. */
const lampAt = (clock: number, night: boolean) =>
	night
		? 0.94 + 0.04 * Math.sin(clock * 1.9) + 0.02 * Math.sin(clock * 5.3)
		: 0.35 + 0.6 * soft(0.6 + 0.6 * Math.sin(clock * 0.24 + 0.6));

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const few = banner || stage.touch;
	const art = artOf(stage, rooftopArt);
	const lights = lightsOf(root, ["lamp-a", "flash-1", "snow-0", "snow-1"]);
	const next = repeat(FLASHES, 1.1);
	const water = waterOf(view, few);
	const spy = createSpy(view.stands, few);
	let struck = Number.NEGATIVE_INFINITY;
	/** First a few drops, then it is properly raining. */
	const rain = () => soft((stage.clock + 1) / 4);

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			lights([
				lampAt(clock, night) * soft((clock + 0.3) / 1.6),
				flashAt(clock - struck) * (night ? 0.95 : 0.85),
				(night ? 0.45 : 0.6) * rain(),
				(night ? 0.42 : 0.55) * rain(),
			]);
			const pen = wipe(stage, view.tall);
			const sheets = art.now();
			if (!(pen && sheets)) {
				return;
			}
			water.draw(pen, clock, night);
			spy.draw(pen, clock, sheets, night);
		},
		fly: flyOf(root, stage, [0.95, 0.68]),
		load: art.load,
		move: () => {
			const { clock } = stage;
			if (next.due(clock)) {
				struck = clock;
			}
			water.move(clock, rain());
			spy.move(clock);
		},
		open: () => undefined,
		// Rings open all the time, but only the Spy and the lightning are quick.
		rest: () =>
			stage.clock - struck < FLASH || spy.busy(stage.clock) ? 0 : 0.03,
	});
}
