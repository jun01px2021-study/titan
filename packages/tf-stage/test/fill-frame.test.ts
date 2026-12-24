import { describe, expect, test } from "bun:test";

import type { Vec3 } from "../src/camera";
import { bestYaw, fillFrame } from "../src/fill-frame";

const FOV = 24;
const EDGE = Math.tan((FOV * Math.PI) / 360);

/** How far from the middle of the picture a point is drawn, 1 at its edge. */
function drawn([x, y, z]: Vec3, yaw: number, camera: Vec3): [number, number] {
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	const depth = camera[2] - (z * cos - x * sin);
	return [
		(x * cos + z * sin - camera[0]) / (depth * EDGE),
		(y - camera[1]) / (depth * EDGE),
	];
}

const STANDING: Vec3[] = [
	[-0.4, 0, 0.1],
	[0.4, 0, -0.1],
	[0, 1.9, 0],
	[0.3, 1.2, 0.5],
];
/** Arms out to the front and the back: from the front he looks narrow. */
const REACHING: Vec3[] = [
	[-0.2, 0, 0],
	[0.2, 0, 0],
	[0, 1.8, 0],
	[0, 1.3, 1],
	[0, 1.3, -1],
];

describe("fillFrame", () => {
	test.each([0, -0.42, 1, 3])(
		"turned by %p he is in the picture and fills it",
		(yaw) => {
			for (const points of [STANDING, REACHING]) {
				const camera = fillFrame(points, yaw, FOV) as Vec3;
				const spots = points.map((point) => drawn(point, yaw, camera));
				const far = Math.max(...spots.flat().map(Math.abs));
				expect(far).toBeLessThanOrEqual(1);
				expect(far).toBeGreaterThan(0.9);
			}
		}
	);

	test("one who lies on one side of his spot is in the middle", () => {
		const points: Vec3[] = [
			[2, 0, 0],
			[3, 1, 0],
		];
		expect(fillFrame(points, 0, FOV)?.[0]).toBeCloseTo(2.5);
	});

	test("nothing without points", () => {
		expect(fillFrame([], 0, FOV)).toBeNull();
	});
});

describe("bestYaw", () => {
	test("a pose that shows from the usual side stays so", () => {
		expect(bestYaw(STANDING, -0.42)).toBe(-0.42);
	});

	test("arms out to the front are seen from the side", () => {
		expect(Math.abs(bestYaw(REACHING, -0.42))).toBeGreaterThanOrEqual(0.7);
	});
});
