import { describe, expect, test } from "bun:test";

import type { Vec3 } from "../src/camera";
import { type MercFrame, mercFrame, reachFrame } from "../src/merc-frame";

const FOV = 24;
const TALL = Math.tan((FOV * Math.PI) / 360);
/** What the stage holds in view for a taunt. */
const HEIGHT = 1.35;
/** A phone's portrait picture up to a wide desktop one. */
const ASPECTS = [0.6, 0.75, 1, 16 / 9];
const YAWS = [-0.95, -0.42, 0, 1.3, Math.PI];

/** A Scout dancing on the spot, arms no higher than his cap. */
const DANCE: readonly Vec3[] = [
	[0, 0, 0.1],
	[0, 0.98, 0],
	[0.3, 0.7, 0.1],
	[-0.3, 0.7, -0.1],
];
/** The same, with a jump well over the top of the picture. */
const JUMP: readonly Vec3[] = [...DANCE, [0.1, 1.9, 0.05]];
/** The same, with a kick out to his left. */
const KICK: readonly Vec3[] = [...DANCE, [1, 0.7, 0]];

const view = (aspect: number) => ({
	aspect,
	fov: FOV,
	height: HEIGHT,
	width: 0.8,
});

/** The farthest from the middle any point shows once he is turned, across
 * and upright: 1 is the edge of the picture. Worked out from the rays of the
 * camera, apart from the code under test. */
function edges(
	{ position, target }: MercFrame,
	aspect: number,
	points: readonly Vec3[],
	yaw: number
) {
	const pitch = Math.atan2(target[1] - position[1], position[2]);
	const shown = points.map(([x, y, z]) => {
		const right = x * Math.cos(yaw) + z * Math.sin(yaw);
		const near = z * Math.cos(yaw) - x * Math.sin(yaw);
		const away = Math.hypot(y - position[1], position[2] - near);
		const angle = Math.atan2(y - position[1], position[2] - near) - pitch;
		return {
			across: Math.abs(right) / (away * Math.cos(angle) * TALL * aspect),
			upright: Math.abs(Math.tan(angle)) / TALL,
		};
	});
	return {
		across: Math.max(...shown.map(({ across }) => across)),
		upright: Math.max(...shown.map(({ upright }) => upright)),
	};
}

describe("reachFrame", () => {
	test("a taunt that fits keeps the frame it had", () => {
		for (const aspect of ASPECTS) {
			for (const yaw of YAWS) {
				expect(reachFrame(view(aspect), DANCE, yaw)).toEqual(
					mercFrame(view(aspect))
				);
			}
			expect(reachFrame(view(aspect), [], 0)).toEqual(mercFrame(view(aspect)));
		}
	});

	test("a jump fits from cap to feet on every picture, however he is turned", () => {
		for (const aspect of ASPECTS) {
			const plain = mercFrame(view(aspect));
			expect(edges(plain, aspect, JUMP, 0).upright).toBeGreaterThan(1);
			for (const yaw of YAWS) {
				const frame = reachFrame(view(aspect), JUMP, yaw);
				const { across, upright } = edges(frame, aspect, JUMP, yaw);
				expect(across).toBeLessThan(1);
				expect(upright).toBeLessThan(1);
				// And no further back than that takes.
				expect(upright).toBeGreaterThan(0.9);
				expect(frame.position[2]).toBeGreaterThan(plain.position[2]);
			}
		}
	});

	test("a kick to the side takes it back on a phone, not on a wide screen", () => {
		const phone = reachFrame(view(0.6), KICK, 0);
		expect(phone.position[2]).toBeGreaterThan(mercFrame(view(0.6)).position[2]);
		expect(phone.target).toEqual(mercFrame(view(0.6)).target);
		expect(edges(phone, 0.6, KICK, 0).across).toBeLessThan(1);
		expect(edges(phone, 0.6, KICK, 0).across).toBeGreaterThan(0.9);
		expect(reachFrame(view(16 / 9), KICK, 0)).toEqual(mercFrame(view(16 / 9)));
	});

	test("a kick away from the camera needs no more room", () => {
		expect(reachFrame(view(0.6), KICK, Math.PI / 2)).toEqual(
			mercFrame(view(0.6))
		);
	});

	test("a point far out of the scene does not send the camera after it", () => {
		const frame = reachFrame(view(1), [...DANCE, [0, 40, 0]], 0);
		expect(frame.position[2]).toBeCloseTo(
			mercFrame(view(1)).position[2] * 2.5,
			6
		);
	});
});
