// The water of Deep Sea Lab (#1836): where a place of the scene is in the
// picture, and the bubbles that rise in it. For living-deepsea.ts.
import { between, swell } from "./living-parts";

/** A place of the scene: right of the lab's middle, towards the viewer, up. */
export type Place = readonly [right: number, near: number, up: number];

/** The cameras of scenes/deep_sea_lab.py, and the size of their layers. */
export const VIEWS = {
	banner: {
		eye: [-260, 6100, 420],
		sharp: 1005.7,
		tall: 432,
		tilt: 0.0454,
		wide: 1728,
	},
	page: {
		eye: [60, 6100, 230],
		sharp: 1662.2,
		tall: 1296,
		tilt: 0.0733,
		wide: 2073,
	},
} as const;

/** Where a place is in the picture, and the pixels for one unit there. */
export function cameraOf(view: keyof typeof VIEWS) {
	const { eye, sharp, tall, tilt, wide } = VIEWS[view];
	return ([right, near, up]: Place) => {
		const [deep, high] = [eye[1] - near, up - eye[2]];
		const unit = sharp / (deep + high * tilt);
		return {
			unit,
			x: wide / 2 + (right - eye[0]) * unit,
			y: tall / 2 - (high - deep * tilt) * unit,
		};
	};
}

/** A canvas that is never on the page. */
export function drawable(wide: number, tall: number) {
	const canvas = document.createElement("canvas");
	canvas.width = wide;
	canvas.height = tall;
	return { canvas, pen: canvas.getContext("2d") };
}

/** Bubbles that wobble up and grow. */
export function bubbles(size: number) {
	let all: { born: number; from: Place; size: number; turn: number }[] = [];
	return {
		add: (clock: number, [right, near, up]: Place, count: number) => {
			for (let i = 0; i < count; i += 1) {
				all.push({
					born: clock + i * between([0.02, 0.16]),
					from: [right + between([-70, 70]), near, up],
					size: between([0.3, 1]) ** 2 * size + 9,
					turn: Math.random() * 6.3,
				});
			}
		},
		/** Each one's place now, its width in units and how clear it is. */
		all: (clock: number) =>
			all.map(({ born, from: [right, near, up], size: wide, turn }) => {
				const age = Math.max(0, clock - born);
				const high = age * (150 + wide * 2.4) + age * age * 9;
				return {
					alpha: clock < born ? 0 : swell(age, 8, 0.4, 3),
					place: [
						right + Math.sin(age * 2.6 + turn) * (14 + age * 7),
						near,
						up + high,
					] as Place,
					wide: wide * (1 + age * 0.09),
				};
			}),
		move: (clock: number) => {
			all = all.filter(({ born }) => clock - born < 8);
		},
	};
}
