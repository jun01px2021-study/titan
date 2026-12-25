// Midnight at the clock tower of Helltower (#1836), an act of living-stage.ts.
// A red and a blue cart climb the tracks on both sides, and the pendulum
// swings. Then the hands of the clock meet at twelve: the carts stop, the bell
// swings, green light breaks out of the ground, and skeletons climb out and
// sink back.
import {
	artOf,
	between,
	type Cell,
	DOT,
	dotOf,
	lightsOf,
	motes,
	pick,
	type Range,
	soft,
	stamp,
	stutter,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

/** A place in the picture, and the pixels for one unit of the scene there. */
type Place = readonly [x: number, y: number, unit: number];

interface View {
	/** Where the bell hangs from. */
	bell: Place;
	/** The middle of the dial. The pendulum hangs from there too. */
	clock: Place;
	/** How far out a cart is out of the picture. */
	end: number;
	/** Where the skeletons come from, the farthest first. */
	holes: readonly Place[];
	/** The size of the layers. */
	tall: number;
	/** Each track: the wall its carts come from, and the places of BENDS. */
	tracks: readonly { cart: Cell; door: number; way: readonly Place[] }[];
	/** Pixels for one unit of the scene in the yard. */
	unit: number;
	wide: number;
	/** Where the mist lies. */
	yard: number;
}

/** The sheet of parts: 150 units and 225 pixels for each. */
const PART = 150;
const cellOf = (at: number): Cell => [at * 225, 0, 225, 225];
const BELL = cellOf(0);
const HAND = cellOf(1);
const PENDULUM = cellOf(2);
const RED = cellOf(3);
const BLUE = cellOf(4);

/** Where a track bends, in units from the middle of the yard: flat, then up
 * its hill, then flat again. */
const BENDS = [0, 470, 1560, 3000];

const VIEWS: Readonly<Record<"banner" | "page", View>> = {
	banner: {
		bell: [958.5, 101.6, 0.2435],
		clock: [866.4, 84.2, 0.2432],
		end: 1950,
		holes: [
			[154.8, 391.1, 0.6276],
			[1124.2, 395.5, 0.6506],
			[464.2, 396.4, 0.6554],
			[1478, 397.3, 0.6602],
			[790.3, 399.3, 0.6702],
			[232.3, 405.4, 0.7019],
			[1320.4, 407.5, 0.7131],
			[974.5, 412.1, 0.7367],
			[549.4, 414.4, 0.7491],
		],
		tall: 432,
		tracks: [
			{
				cart: RED,
				door: 729.5,
				way: [
					[864, 360.1, 0.5089],
					[624.8, 360.1, 0.5089],
					[81.4, 151.7, 0.5017],
					[-641, 151.7, 0.5017],
				],
			},
			{
				cart: BLUE,
				door: 998.5,
				way: [
					[864, 360.1, 0.5089],
					[1103.2, 360.1, 0.5089],
					[1646.6, 151.7, 0.5017],
					[2369, 151.7, 0.5017],
				],
			},
		],
		unit: 0.5092,
		wide: 1728,
		yard: 380,
	},
	page: {
		bell: [1961.8, 551.8, 0.443],
		clock: [1774.5, 531.1, 0.4275],
		end: 3200,
		holes: [
			[1049.4, 1069.1, 0.9866],
			[1604.5, 1105.4, 1.1484],
			[1256.5, 1106.2, 1.152],
			[1909.7, 1159.4, 1.3893],
		],
		tall: 1296,
		tracks: [
			{
				cart: RED,
				door: 1946,
				way: [
					[2212.6, 1053.5, 0.9881],
					[1705.9, 1036.2, 0.9051],
					[811.9, 695.1, 0.7349],
					[11.6, 721.5, 0.6078],
				],
			},
		],
		unit: 0.9897,
		wide: 2073,
		yard: 1080,
	},
};

const UNDER_DIAL = 140;
/** A cart starts in the station. How fast it goes, in units each second. */
const START = 170;
const SPEED = 27;
const CART = 1.6;
/** From the rails to the middle of a cart, and half its wheels. */
const CART_HIGH = 58 * CART + 6;
const AXLE = 20 * CART;

/** The sheet of skeletons: two ways out of the ground, each in twelve poses. */
const ACROSS = 6;
const POSES = 12;
const BONE: Cell = [0, 0, 198, 189];
const BONE_WIDE = 154;
/** From the ground to the middle of a pose. */
const BONE_HIGH = 68.25;
/** Seconds to climb out, and to sink back. */
const RISE = 1.9;
const SINK = 1.7;

/** Seconds from one midnight to the next, and until the first. */
const HOUR = 46;
const FIRST = 5.5;
/** Seconds the ground is open, and the skeletons are out. */
const OPEN = 14.5;
const OUT = 10.4;
/** Seconds after the first toll in which each comes. */
const LATE = [0.9, 2.1, 1.5, 0.5, 1.2, 0.2, 1.8, 0.7, 2.4];

/** The act's own pictures, by day or by night. */
export const helltowerArt = (night: boolean) => {
	const mode = night ? "night" : "day";
	return {
		bones: `/themes/helltower/bones-${mode}.webp`,
		mist: "/themes/helltower/mist.webp",
		parts: `/themes/helltower/parts-${mode}.webp`,
	};
};

/** The pose of a skeleton `age` seconds after it came. */
function poseAt(age: number, look: number) {
	const last = POSES - 1;
	const left = OUT - age;
	if (age < RISE) {
		return Math.floor((age / RISE) * last);
	}
	if (left < SINK) {
		return Math.floor((left / SINK) * last);
	}
	// It stretches and looks round.
	return last - Math.round(1 + Math.sin((age - RISE) * 2.2 + look));
}

/** The place `out` units along a track, as the camera sees it. */
function along(way: readonly Place[], out: number): Place {
	const bend = Number(out >= 470) + Number(out >= 1560);
	const [from, to] = [way[bend], way[bend + 1]] as [Place, Place];
	const [low, high] = [BENDS[bend], BENDS[bend + 1]] as [number, number];
	const at = (out - low) / (high - low);
	const mix = (a: number, b: number) =>
		(a / from[2]) * (1 - at) + (b / to[2]) * at;
	const far = mix(1, 1);
	return [mix(from[0], to[0]) / far, mix(from[1], to[1]) / far, 1 / far];
}

/** Banks of mist that go over the yard. */
const banks = (count: number) =>
	Array.from({ length: count }, (_, at) => ({
		at: (at + between([0, 0.6])) / count,
		cell: [(at % 4) * 128, 0, 128, 128] as Cell,
		high: between([-70, 60]),
		speed: between([0.006, 0.013]) * (at % 2 ? 1 : 1.4),
		wide: between([0.7, 1.25]),
	}));

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const { bell, clock: dial, end, holes, tall, tracks, unit, wide } = view;
	const art = artOf(stage, helltowerArt);
	const lights = lightsOf(root, ["lamp-a", "lamp-b"]);
	const green = dotOf("#7dff6a");
	const mist = banks(banner || stage.touch ? 4 : 6);
	/** Green light that rises from the ground. */
	const breath = motes({
		by: () => [between([-12, 12]) * unit, between([-210, -90]) * unit],
		colour: "#9dff8a",
		// None by themselves: they come out of the ground at midnight.
		every: [1e9, 1e9],
		from: () => {
			const [x, y, size] = pick(holes);
			return [x + between([-46, 46]) * size, y - 6 * size];
		},
		life: [2.2, 4.6],
		sway: 7 * unit,
		wide: [4 * unit, 11 * unit] as Range,
	});
	const dust = motes({
		by: () => [between([60, 190]) * unit, between([-70, 30]) * unit],
		colour: "#ffd59a",
		every: [0.35, 0.8],
		from: () => [Math.random() * wide, between([0.35, 0.95]) * tall],
		life: [5, 9],
		sway: 9 * unit,
		wide: [3 * unit, 7 * unit] as Range,
	});
	/** How far the carts went, in units. */
	let hauled = 0;
	let breathed = 0;

	/** Seconds since the last midnight; less than 0 before the first. */
	const since = () =>
		stage.clock < FIRST ? stage.clock - FIRST : (stage.clock - FIRST) % HOUR;

	/** A part that turns round a point `off` units over its middle. */
	const hang = (
		pen: CanvasRenderingContext2D,
		parts: HTMLImageElement,
		cell: Cell,
		at: { from: Place; off: number; turn: number; wide: number }
	) => {
		const [x, y, size] = at.from;
		stamp(pen, parts, cell, {
			turn: at.turn,
			wide: at.wide * size,
			x: x - Math.sin(at.turn) * at.off * size,
			y: y + Math.cos(at.turn) * at.off * size,
		});
	};

	const drawTower = (
		pen: CanvasRenderingContext2D,
		parts: HTMLImageElement,
		age: number
	) => {
		const ring = age < 0 ? 0 : swell(age, 15, 1.6, 9);
		const turn = (age / HOUR) * Math.PI * 2;
		pen.save();
		pen.beginPath();
		// The dial hides its upper part.
		pen.rect(0, dial[1] + UNDER_DIAL * dial[2], wide, tall);
		pen.clip();
		hang(pen, parts, PENDULUM, {
			from: dial,
			off: 172,
			turn: 0.11 * Math.sin(stage.clock * 2.1),
			wide: PART / 0.4,
		});
		pen.restore();
		// Both hands meet at twelve once every HOUR.
		hang(pen, parts, HAND, {
			from: dial,
			off: -36,
			turn: 0.24 * Math.sin(turn),
			wide: (PART * 0.62) / 0.95,
		});
		hang(pen, parts, HAND, {
			from: dial,
			off: -54,
			turn,
			wide: (PART * 0.92) / 0.95,
		});
		hang(pen, parts, BELL, {
			from: bell,
			off: 95,
			turn: 0.42 * ring * Math.sin(age * 2.7),
			wide: (PART * 1.7) / 1.15,
		});
	};

	const drawCarts = (
		pen: CanvasRenderingContext2D,
		parts: HTMLImageElement
	) => {
		for (const [side, { cart, door, way }] of tracks.entries()) {
			const left = side === 0;
			pen.save();
			pen.beginPath();
			// A cart comes out from behind the wall of the station.
			pen.rect(left ? 0 : door, 0, left ? door : wide - door, tall);
			pen.clip();
			for (const nth of [0, 1]) {
				const ahead = (nth + (left ? 0.62 : 0.3)) / 2;
				const loop = end - START;
				const out = START + ((hauled + ahead * loop) % loop);
				const [x, y, size] = along(way, out);
				const [back, front] = [along(way, out - AXLE), along(way, out + AXLE)];
				const turn = Math.atan((front[1] - back[1]) / (front[0] - back[0]));
				const high = CART_HIGH + Math.sin(hauled * 0.9 + nth * 2) * 0.35;
				stamp(pen, parts, cart, {
					turn,
					wide: PART * CART * size,
					x: x + Math.sin(turn) * high * size,
					y: y - Math.cos(turn) * high * size,
				});
			}
			pen.restore();
		}
	};

	const drawBones = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		since12: number
	) => {
		for (const [at, [x, y, size]] of holes.entries()) {
			const age = since12 - 0.6 - (LATE[at] ?? 0);
			if (age < 0 || age > OUT) {
				continue;
			}
			const pose = poseAt(age, at) + (at % 2) * POSES;
			const [, , across, down] = BONE;
			const row = Math.floor(pose / ACROSS);
			const near = Math.min(age, OUT - age);
			// The light it breaks out through.
			stamp(pen, green, DOT, {
				alpha: 0.4 * swell(age, OUT, 0.5, 0.9),
				flat: 2.2,
				wide: 62 * size,
				x,
				y: y - 4 * size,
			});
			stamp(pen, sheet, [(pose % ACROSS) * across, row * down, across, down], {
				alpha: soft(near * 6),
				flat: at % 3 ? 1 : -1,
				wide: BONE_WIDE * size,
				x,
				y: y - BONE_HIGH * size,
			});
		}
	};

	const drawMist = (
		pen: CanvasRenderingContext2D,
		sheet: HTMLImageElement,
		light: number
	) => {
		for (const { at, cell, high, speed, wide: size } of mist) {
			const across = (at + stage.clock * speed) % 1;
			stamp(pen, sheet, cell, {
				alpha:
					swell(across, 1, 0.16) * (stage.night ? 0.11 + light * 0.06 : 0.09),
				flat: 2.4,
				wide: size * 330 * unit,
				x: (across * 1.3 - 0.15) * wide,
				y: view.yard + high * unit,
			});
		}
	};

	/** How far the ground is open: up slowly, then in time with the bell. */
	const greenLight = (age: number) => {
		const open = age < 0 ? 0 : swell(age - 0.3, OPEN, 1.1, 3.4);
		const toll = 0.88 + 0.12 * Math.cos(age * 2.7);
		return open * toll;
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const age = since();
			const light = greenLight(age);
			const flicker =
				0.93 + 0.05 * Math.sin(clock * 5.3) * Math.sin(clock * 2.1);
			lights([
				stutter(clock - 0.9) * flicker * (1 - light * 0.25),
				Math.max(light, 0.1 + 0.05 * Math.sin(clock * 0.9)),
			]);
			const pictures = art.now();
			const pen = wipe(stage, tall);
			if (!(pen && pictures)) {
				return;
			}
			const { bones, mist: fog, parts } = pictures;
			drawTower(pen, parts, age);
			drawCarts(pen, parts);
			drawBones(pen, bones, age);
			drawMist(pen, fog, light);
			breath.draw(pen, clock, night ? 0.9 : 0.3);
			if (!night) {
				dust.draw(pen, clock, 0.5);
			}
		},
		load: art.load,
		move: (dt) => {
			const age = since();
			// The carts rest while the bell rings.
			const rests = age < 0 ? 0 : swell(age, OPEN + 1, 1.8, 2.5);
			hauled += dt * SPEED * (1 - rests);
			if (greenLight(age) > 0.4 && stage.clock - breathed > 0.22) {
				breathed = stage.clock;
				breath.burst(stage.clock, 1);
			}
			breath.move(stage.clock);
			dust.move(stage.clock);
		},
		open: () => undefined,
		// The pendulum never stops, so there is no moment to rest in.
		rest: () => 0,
	});
}
