import { describe, expect, test } from "bun:test";
import { FARM_BUILDING_IDS } from "@hype/contracts/farm-buildings";

import { FARM_SITES, SPRAY_DROPS, sprayDrop } from "./farm-3d-buildings-spec";
import { farmModels } from "./farm-3d-spec";

const MODEL_PATH = /^[a-z0-9_]+(\/[a-z0-9_]+)+$/;

describe("the farm's buildings in 3D", () => {
	test("every building has a place behind the beds and models to stand there", () => {
		expect(Object.keys(FARM_SITES).sort()).toEqual(
			[...FARM_BUILDING_IDS].sort()
		);
		const models = farmModels();
		for (const id of FARM_BUILDING_IDS) {
			const { at, pieces } = FARM_SITES[id];
			expect(at[1], id).toBeLessThan(-0.9);
			expect(pieces.length, id).toBeGreaterThan(0);
			for (const piece of pieces) {
				expect(piece.model).toMatch(MODEL_PATH);
				expect(piece.height).toBeGreaterThan(0);
				expect(models).toContain(piece.model);
			}
		}
	});

	test("a drop leaves the nozzle, rises and lands near its spigot", () => {
		expect(sprayDrop(0, 0)).toEqual([0, 0, 0]);
		expect(sprayDrop(0, 0.4)[1]).toBeGreaterThan(0.3);
		for (let i = 0; i < SPRAY_DROPS; i += 1) {
			for (let t = 0; t < 5; t += 0.13) {
				const [x, y, z] = sprayDrop(i, t);
				expect(Math.hypot(x, z)).toBeLessThan(0.5);
				expect(y).toBeGreaterThan(-0.2);
				expect(y).toBeLessThan(0.5);
			}
		}
	});
});
