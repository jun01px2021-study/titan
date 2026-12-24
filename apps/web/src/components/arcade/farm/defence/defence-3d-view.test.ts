import { describe, expect, test } from "bun:test";

import { DEFENCE } from "@hype/contracts/farm-defence-rules";
import { Matrix4, PerspectiveCamera, Vector3 } from "three";

import {
	FIELD,
	fitCamera,
	groundTransform,
	SHOTS,
	TILE_LAYER,
	xAt,
	zAt,
} from "./defence-3d-view";

function cameraOf(shot: (typeof SHOTS)["desk"], aspect: number) {
	const { at, way } = fitCamera(shot, aspect);
	const camera = new PerspectiveCamera(shot.fov, aspect, 0.05, 600);
	camera.position.set(...at);
	camera.lookAt(at[0] + way[0], at[1] + way[1], at[2] + way[2]);
	camera.updateMatrixWorld(true);
	camera.updateProjectionMatrix();
	return camera;
}

describe("the field's camera", () => {
	for (const [name, shot] of Object.entries(SHOTS)) {
		for (const aspect of [shot.aspect, 1, 2.2]) {
			test(`${name}: all of the field is in a picture of ${aspect.toFixed(2)}`, () => {
				const camera = cameraOf(shot, aspect);
				const seen: number[] = [];
				for (const x of [shot.box.least[0], shot.box.most[0]]) {
					for (const y of [shot.box.least[1], shot.box.most[1]]) {
						for (const z of [shot.box.least[2], shot.box.most[2]]) {
							const at = new Vector3(x, y, z).project(camera);
							seen.push(Math.abs(at.x), Math.abs(at.y));
						}
					}
				}
				expect(Math.max(...seen)).toBeLessThanOrEqual(1.0001);
				// And it is as close as it can be.
				expect(Math.max(...seen)).toBeGreaterThan(0.999);
			});
		}
	}
});

describe("the tiles over the field", () => {
	test("a tile of the page lies on its tile of the ground", () => {
		const [width, height] = [390, 300];
		const camera = cameraOf(SHOTS.phone, width / height);
		const clip = new Matrix4().multiplyMatrices(
			camera.projectionMatrix,
			camera.matrixWorldInverse
		);
		const text = groundTransform(clip.elements, width, height);
		const m = text.slice("matrix3d(".length, -1).split(",").map(Number);
		for (const [u, v] of [
			[0, 0],
			[1, 0],
			[0.3, 0.7],
			[1, 1],
		] as const) {
			const px = u * TILE_LAYER.width;
			const py = v * TILE_LAYER.height;
			const row = (at: number) =>
				(m[at] ?? 0) * px + (m[at + 4] ?? 0) * py + (m[at + 12] ?? 0);
			const real = new Vector3(u * FIELD.wide, 0, v * FIELD.deep).project(
				camera
			);
			expect(row(0) / row(3)).toBeCloseTo(((real.x + 1) / 2) * width, 2);
			expect(row(1) / row(3)).toBeCloseTo(((1 - real.y) / 2) * height, 2);
		}
	});

	test("a tile is big enough for a finger on a phone", () => {
		const [width, height] = [390, 300];
		const camera = cameraOf(SHOTS.phone, width / height);
		const spot = (x: number, z: number) => {
			const at = new Vector3(x, 0, z).project(camera);
			return [((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height] as const;
		};
		const [left, top] = spot(0, 0);
		const [right] = spot(FIELD.wide / DEFENCE.tiles, 0);
		const [, bottom] = spot(0, FIELD.deep / DEFENCE.lanes);
		expect(right - left).toBeGreaterThan(28);
		expect(bottom - top).toBeGreaterThan(28);
	});
});

test("the rules' places are on the field", () => {
	expect(xAt(0)).toBe(0);
	expect(xAt(DEFENCE.tiles * DEFENCE.tile)).toBe(FIELD.wide);
	expect(zAt(0)).toBeLessThan(zAt(DEFENCE.lanes - 1));
	expect(zAt(DEFENCE.lanes - 1)).toBeLessThan(FIELD.deep);
});
