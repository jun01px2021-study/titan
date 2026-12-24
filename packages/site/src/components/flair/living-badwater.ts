// The desert of Badwater at Sundown (#1836), an act of living-stage.ts. The sun
// sinks a little while the page is open and comes back while it is hidden. The
// air shimmers over the horizon and dust drifts by; a tumbleweed crosses now and
// then. Rarely someone pushes the bomb cart past the sun, and the lamps of the
// town come on behind it. Every chance comes from one seed. The shadows that
// stretch out at the start are in themes/badwater-sundown.css.
import {
	artOf,
	type Cell,
	DOT,
	dotOf,
	lightsOf,
	part,
	type Range,
	type Spot,
	soft,
	stamp,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** A strip of the horizon with nothing near in front of it. */
type Strip = readonly [left: number, top: number, wide: number, high: number];

interface View {
	/** The rails: where the cart comes in and leaves, and how many pixels one
	 * unit of its sheet is at each end. It shows between the two `seen`: past
	 * them it is behind something. */
	cart: { from: Spot; scale: Range; seen: Range; to: Spot };
	/** Dust starts between these heights. */
	dust: Range;
	/** The prefix of the layers' files. */
	files: string;
	shimmer: readonly Strip[];
	/** Where the sun goes down (DISC in tools/theme-art/arts). */
	sun: Spot;
	tall: number;
	/** The line the tumbleweed rolls along; it stops at a share of it. `ground`
	 * is whether the picture shows what it rolls on. */
	weed: { ground: boolean; line: readonly Spot[]; stop: number; wide: number };
	wide: number;
}

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		cart: {
			from: [1530, 208],
			scale: [0.6, 0.6],
			seen: [1133, 1475],
			to: [1046, 124],
		},
		dust: [150, 420],
		files: "banner-",
		shimmer: [
			[1440, 92, 150, 54],
			[1136, 212, 310, 56],
		],
		sun: [1287, 158],
		tall: 432,
		weed: {
			ground: false,
			line: [
				[1780, 420],
				[1480, 414],
				[1180, 420],
				[1000, 480],
			],
			stop: 0.6,
			wide: 62,
		},
		wide: 1728,
	},
	page: {
		cart: {
			from: [-260, 500],
			scale: [2.0, 1.6],
			seen: [0, 2073],
			to: [760, 567],
		},
		dust: [700, 1260],
		files: "",
		shimmer: [[1962, 580, 111, 120]],
		sun: [202, 456],
		tall: 1296,
		weed: {
			ground: true,
			line: [
				[-80, 1196],
				[520, 1178],
				[1240, 1190],
				[2160, 1160],
			],
			stop: 0.2,
			wide: 118,
		},
		wide: 2073,
	},
};

/** The sheets: the cart alone, and six steps of the one who pushes it. */
const CART: Cell = [0, 0, 360, 300];
const STEP = 150;
const STEPS = 6;
const STEP_TALL = 170;
const WEED: Cell = [0, 0, 200, 200];
/** The tumbleweed with its light on, and the room around it. */
const RIM: Cell = [0, 0, 144, 144];
const RIM_ROOM = 1.2;

/** Seconds the sun takes to go down, and how much faster it comes back. */
const SUNDOWN = 240;
const BACK = 4;
/** How far it sinks, as a share of the picture's height. */
const SINK = { banner: 0.03, page: 0.016 } as const;

const FIRST_WEED = 5;
const FIRST_CART = 15;
const SMALL: Range = [12, 20];
const BIG: Range = [45, 70];
/** Seconds of the cart on its rails, and of the lamps after it. */
const RIDE = 15;
const LAMPS = 24;

/** The act's own pictures, by day or by night. */
export const badwaterArt = (night: boolean) => {
	const mode = night ? "night" : "day";
	return {
		"banner-mesa": `/themes/badwater-sundown/banner-mesa-${mode}.webp`,
		cart: `/themes/badwater-sundown/cart-${mode}.webp`,
		mesa: `/themes/badwater-sundown/mesa-${mode}.webp`,
		push: `/themes/badwater-sundown/push-${mode}.webp`,
		weed: `/themes/badwater-sundown/weed-${mode}.webp`,
	};
};

/** Chance that is the same on every visit. */
function chanceOf(seed: number) {
	let state = seed;
	return ([from, to]: Range) => {
		state = (state * 16_807) % 2_147_483_647;
		return from + ((state - 1) / 2_147_483_646) * (to - from);
	};
}
type Chance = ReturnType<typeof chanceOf>;

const along = ([from, to]: Range, share: number) => from + (to - from) * share;

/** A place on a line of many points. */
function onLine(line: readonly Spot[], share: number) {
	const step = part(share) * (line.length - 1);
	const at = Math.min(line.length - 2, Math.floor(step));
	const [from, to] = [line[at] as Spot, line[at + 1] as Spot];
	return {
		x: along([from[0], to[0]], step - at),
		y: along([from[1], to[1]], step - at),
	};
}

/** The sun goes down while someone looks, and up again while nobody does. */
function sunOf(root: HTMLElement, sink: number) {
	const layer = root.querySelector<HTMLElement>(".theme-layer--sun");
	let gone = 0;
	let last = performance.now();
	let shown = "";
	return () => {
		const now = performance.now();
		const passed = (now - last) / 1000;
		last = now;
		// The scene rests for less than a second: longer, and it was hidden.
		gone += passed > 3 ? -passed * BACK : passed;
		gone = Math.min(SUNDOWN, Math.max(0, gone));
		const down = `translate3d(0, ${(soft(gone / SUNDOWN) * sink * 100).toFixed(2)}%, 0)`;
		if (layer && down !== shown) {
			shown = down;
			layer.style.transform = down;
		}
	};
}

/** Dust in the low light, carried by one slow wind. */
function dustOf({ dust, tall, wide }: View, chance: Chance) {
	const dots = { day: dotOf("#ffdca0"), night: dotOf("#c98a86") };
	const grains = Array.from({ length: 26 }, () => ({
		big: chance([0.004, 0.012]) * tall,
		life: chance([9, 16]),
		sway: chance([0.006, 0.02]) * tall,
		turn: chance([0, 6.3]),
		x: chance([-0.1, 0.95]) * wide,
		y: chance(dust),
	}));
	return (pen: CanvasRenderingContext2D, clock: number, night: boolean) => {
		for (const { big, life, sway, turn, x, y } of grains) {
			const age = (clock + turn * 5) % life;
			stamp(pen, night ? dots.night : dots.day, DOT, {
				alpha: (night ? 0.22 : 0.5) * swell(age, life, 3),
				wide: big,
				x: x + (age / life) * tall * 0.24,
				y: y + Math.sin(age * 0.8 + turn) * sway - (age / life) * tall * 0.03,
			});
		}
	};
}

/** Hot air: the far land is drawn once more in thin rows that sway. */
function shimmer(
	pen: CanvasRenderingContext2D,
	{ shimmer: strips, tall, wide }: View,
	mesa: HTMLImageElement,
	clock: number
) {
	const scale = mesa.naturalWidth / wide;
	const row = tall / 216;
	for (const [left, top, long, high] of strips) {
		for (let y = 0; y < high; y += row) {
			const share = y / high;
			const sway =
				Math.sin(clock * 2.3 + y * 0.42) + Math.sin(clock * 3.7 - y * 0.23);
			pen.globalAlpha = 0.6 * Math.sin(Math.PI * share);
			pen.drawImage(
				mesa,
				left * scale,
				(top + y) * scale,
				long * scale,
				row * scale,
				left + sway * tall * 0.0011,
				top + y,
				long,
				row
			);
		}
	}
	pen.globalAlpha = 1;
}

/** By night a tumbleweed is black on dark land: the side that looks at the
 * sunset gets a thin red rim. The light stays there while the ball turns. */
function rimOf() {
	const [, , PAD] = RIM;
	const pad = document.createElement("canvas");
	pad.width = PAD;
	pad.height = PAD;
	const ink = pad.getContext("2d");
	return (sheet: HTMLImageElement, turn: number, toSun: number) => {
		if (!ink) {
			return pad;
		}
		const middle = PAD / 2;
		ink.clearRect(0, 0, PAD, PAD);
		stamp(ink, sheet, WEED, {
			turn,
			wide: PAD / RIM_ROOM,
			x: middle,
			y: middle,
		});
		// Dark in a circle that has moved away from the sun, red outside it: the
		// ball's own radius is 54.
		const x = middle - Math.cos(toSun) * 18;
		const y = middle - Math.sin(toSun) * 18;
		const light = ink.createRadialGradient(x, y, 52, x, y, 68);
		light.addColorStop(0, "rgb(255 82 52 / 0)");
		light.addColorStop(1, "rgb(255 82 52 / 0.95)");
		ink.globalCompositeOperation = "source-atop";
		ink.fillStyle = light;
		ink.fillRect(0, 0, PAD, PAD);
		ink.globalCompositeOperation = "source-over";
		return pad;
	};
}

/** A tumbleweed. It crosses, stops, thinks about it and goes on. */
function weedOf(
	{ sun, weed: { ground, line, stop, wide } }: View,
	chance: Chance
) {
	const rim = rimOf();
	const IN = 4.2;
	const OUT = 7;
	let start = FIRST_WEED;
	let think = chance([1.6, 2.8]);
	/** How far it has come after this many seconds. */
	const way = (age: number) => {
		if (age < IN) {
			// It rolls out slowly.
			return stop * (1 - (1 - age / IN) ** 2);
		}
		if (age < IN + think) {
			// It rocks forward twice, not sure yet.
			const wait = (age - IN) / think;
			return stop + 0.006 * Math.sin(wait * 12.6) * wait;
		}
		return stop + (1 - stop) * part((age - IN - think) / OUT) ** 1.6;
	};
	const first = line[0] as Spot;
	const last = line.at(-1) as Spot;
	const long = last[0] - first[0];
	return {
		busy: (clock: number) => clock >= start,
		draw: (
			pen: CanvasRenderingContext2D,
			clock: number,
			sheet: HTMLImageElement,
			night: boolean
		) => {
			if (clock < start) {
				return;
			}
			const age = clock - start;
			const gone = way(age);
			const { x, y } = onLine(line, gone);
			const quick = Math.abs(way(age + 0.1) - way(age - 0.1)) * 12;
			const hop = Math.abs(Math.sin(gone * 34)) * part(quick * 2) * wide * 0.32;
			if (ground) {
				// Its long shadow lies on the ground, away from the sun.
				pen.fillStyle = night ? "#0a0d22" : "#352a55";
				pen.globalAlpha = night ? 0.3 : 0.38;
				pen.beginPath();
				pen.ellipse(
					x + wide * 0.5,
					y + wide * 0.41,
					wide * 0.95,
					wide * 0.09,
					0,
					0,
					Math.PI * 2
				);
				pen.fill();
			}
			const turn = (gone * long) / (wide * 0.5);
			if (night) {
				const toSun = Math.atan2(sun[1] - y, sun[0] - x);
				stamp(pen, rim(sheet, turn, toSun), RIM, {
					wide: wide * RIM_ROOM,
					x,
					y: y - hop,
				});
				return;
			}
			stamp(pen, sheet, WEED, { turn, wide, x, y: y - hop });
		},
		move: (clock: number) => {
			if (clock - start > IN + think + OUT) {
				start = clock + chance(SMALL);
				think = chance([1.6, 2.8]);
			}
		},
	};
}

/** The bomb cart on its rails, one pushing it, and the lamps behind it. */
function cartOf(
	{ cart: { from, scale, seen, to }, tall }: View,
	chance: Chance
) {
	let start = FIRST_CART;
	const flip = to[0] < from[0] ? -1 : 1;
	const lean = Math.atan2(to[1] - from[1], to[0] - from[0]);
	const slope = flip < 0 ? lean - Math.PI : lean;
	return {
		busy: (clock: number) => clock >= start && clock < start + RIDE,
		draw: (
			pen: CanvasRenderingContext2D,
			clock: number,
			{ cart, push }: Record<"cart" | "push", HTMLImageElement>
		) => {
			const age = clock - start;
			if (age < 0 || age > RIDE) {
				return;
			}
			const gone = age / RIDE;
			const unit = along(scale, gone);
			// It is out of sight at both ends, or fades into the dusk.
			const alpha = swell(age, RIDE, 1.6);
			pen.save();
			pen.beginPath();
			pen.rect(seen[0], 0, seen[1] - seen[0], tall);
			pen.clip();
			pen.translate(
				along([from[0], to[0]], gone),
				along([from[1], to[1]], gone)
			);
			pen.rotate(slope);
			pen.scale(flip * unit, unit);
			// One pixel of a unit: the wheels stand on 0.
			stamp(pen, cart, CART, {
				alpha,
				wide: 150,
				x: 0,
				y: -48 + Math.sin(age * 9) * 0.5,
			});
			const step = Math.floor(age * 8) % STEPS;
			stamp(pen, push, [step * STEP, 0, STEP, STEP_TALL], {
				alpha,
				wide: 86,
				x: -86,
				y: -42,
			});
			pen.restore();
		},
		/** How bright the town is: its lamps come on once the cart has passed. */
		light: (clock: number) => {
			const age = clock - start - RIDE * 0.45;
			return age < 0 ? 0 : swell(age, LAMPS, 2.4, 7);
		},
		lit: (clock: number) => clock >= start && clock < start + RIDE + LAMPS,
		move: (clock: number) => {
			if (clock > start + RIDE + LAMPS) {
				start = clock + chance(BIG) - LAMPS;
			}
		},
	};
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const chance = chanceOf(banner ? 1837 : 1836);
	const art = artOf(stage, badwaterArt);
	const lights = lightsOf(root, ["lamp-a"]);
	const sink = sunOf(root, banner ? SINK.banner : SINK.page);
	const dust = dustOf(view, chance);
	const weed = weedOf(view, chance);
	const cart = cartOf(view, chance);

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			lights([cart.light(clock)]);
			sink();
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			if (!night) {
				shimmer(
					pen,
					view,
					banner ? pictures["banner-mesa"] : pictures.mesa,
					clock
				);
			}
			cart.draw(pen, clock, pictures);
			dust(pen, clock, night);
			weed.draw(pen, clock, pictures.weed, night);
		},
		load: art.load,
		move: () => {
			weed.move(stage.clock);
			cart.move(stage.clock);
		},
		open: () => undefined,
		// The air is slow; the cart, its lamps and the tumbleweed are not.
		rest: () => {
			const { clock } = stage;
			return weed.busy(clock) || cart.lit(clock) ? 0 : 0.03;
		},
	});
}
