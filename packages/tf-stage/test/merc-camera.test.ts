import { describe, expect, test } from "bun:test";

import type { BuiltMerc } from "../src/merc-build";
import {
	createMercCamera,
	FOV,
	FRAME_HEIGHT,
	type MercSubject,
	TAUNT_HEIGHT,
} from "../src/merc-camera";

const THREE = await import("three");

const ON = { scale: 1, yaw: 0 };
const OPTIONS = { cutout: false, grounded: false, still: false, turns: true };

const STANDING: MercSubject = {
	built: {
		crown: 1,
		foot: 0.3,
		height: 1,
		soles: 0.1,
		top: 1,
		width: 0.6,
	},
	head: null,
	reach: null,
	robot: null,
	room: FRAME_HEIGHT,
	tall: 0.94,
	unusual: false,
};
const DANCING: MercSubject = {
	...STANDING,
	reach: [[0, 0.98, 0]],
	room: TAUNT_HEIGHT,
};
const JUMPING: MercSubject = { ...DANCING, reach: [[0, 1.9, 0]] };

function stage(options: Partial<typeof OPTIONS> = {}) {
	const camera = new THREE.PerspectiveCamera(FOV, 1);
	const view = createMercCamera(camera, { ...OPTIONS, ...options });
	return {
		/** Puts the next merc there, as the stage does; answers how far the
		 * camera is from him right after, and whether it is on the move. */
		next(who: MercSubject) {
			const before = view.seen();
			view.aim(who, ON);
			const moving = view.moveFrom(before);
			if (moving) {
				view.aim(who, ON);
			}
			return { away: camera.position.z, moving };
		},
		/** Lets the camera get there; answers every distance on the way. */
		settle(who: MercSubject) {
			const way: number[] = [];
			while (view.step(1 / 60)) {
				view.aim(who, ON);
				way.push(camera.position.z);
			}
			return way;
		},
		view,
	};
}

describe("createMercCamera", () => {
	test("moves back for a taunt that needs it, and back in after it", () => {
		const { next, settle } = stage();
		const stood = next(STANDING).away;
		expect(next(JUMPING)).toEqual({ away: stood, moving: true });
		const out = settle(JUMPING);
		expect(out.length).toBeGreaterThan(10);
		expect(out).toEqual([...out].sort((a, b) => a - b));
		const back = out.at(-1) ?? 0;
		expect(back).toBeGreaterThan(stood);

		expect(next(STANDING)).toEqual({ away: back, moving: true });
		expect(settle(STANDING).at(-1)).toBe(stood);
	});

	test("poses and taunts that fit are cut to, as before", () => {
		const { next } = stage();
		next(STANDING);
		const dancing = next(DANCING);
		expect(dancing.moving).toBe(false);
		expect(dancing).toEqual(next({ ...DANCING, reach: null }));
		expect(next(STANDING).moving).toBe(false);
	});

	test("holding still, it is there at once", () => {
		const { next, view } = stage({ still: true });
		const stood = next(STANDING).away;
		expect(next(JUMPING).away).toBeGreaterThan(stood);
		expect(view.step(1)).toBe(false);
	});

	test("moves back for a sword over his head, but not on a podium", () => {
		const armed: MercSubject = {
			...STANDING,
			built: { ...STANDING.built, top: 1.3 },
		};
		expect(stage().next(armed).away).toBeGreaterThan(
			stage().next(STANDING).away
		);
		for (const kept of [{ grounded: true }, { cutout: true }]) {
			expect(stage(kept).next(armed).away).toBe(
				stage(kept).next(STANDING).away
			);
		}
	});

	test("on a podium and in a cut-out a taunt is not measured", () => {
		const jumper = { height: 2, reach: () => [[0, 4, 1]] };
		const built = jumper as unknown as BuiltMerc;
		expect(stage().view.reachOf(built, 1)).toEqual([[0, 2, 0.5]]);
		expect(stage({ grounded: true }).view.reachOf(built, 1)).toBeNull();
		expect(stage({ cutout: true }).view.reachOf(built, 1)).toBeNull();
	});
});
