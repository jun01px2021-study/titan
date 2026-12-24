import { describe, expect, test } from "bun:test";
import { FARM_SOILS } from "@hype/contracts/farm-land";
import {
	cropPieces,
	FARM_BED,
	FARM_BUCKET,
	FARM_CROPS,
	FARM_ROW,
	FARM_SOIL_SACKS,
	FARM_SOIL_TINTS,
	FARM_YARD,
	farmModels,
	rowSlots,
} from "./farm-3d-spec";

const MODEL_PATH = /^[a-z0-9_]+(\/[a-z0-9_]+)+$/;

describe("Titan Farm in 3D", () => {
	test("every crop grows through four stages, each with something in it", () => {
		for (const [id, stages] of Object.entries(FARM_CROPS)) {
			expect(stages.length, id).toBe(4);
			for (const stage of stages) {
				expect(stage.length, id).toBeGreaterThan(0);
			}
		}
	});

	test("every piece names a model path the asset host serves and has a size", () => {
		const pieces = [
			...FARM_YARD,
			...FARM_SOIL_SACKS,
			...Object.values(FARM_CROPS).flatMap((stages) => stages.flat()),
		];
		for (const piece of pieces) {
			expect(piece.model).toMatch(MODEL_PATH);
			expect(piece.height).toBeGreaterThan(0);
		}
	});

	test("the model list holds the bed, the bucket, the yard and every crop", () => {
		const models = farmModels();
		expect(models).toContain(FARM_BED.model);
		expect(models).toContain(FARM_BUCKET);
		for (const piece of FARM_YARD) {
			expect(models).toContain(piece.model);
		}
		for (const piece of cropPieces("squash", 3)) {
			expect(models).toContain(piece.model);
		}
		expect(new Set(models).size).toBe(models.length);
	});

	test("beds in the row never touch, and the yard stands behind them", () => {
		const places = rowSlots();
		expect(places.length).toBe(FARM_ROW.reach * 2 + 1);
		expect(places[FARM_ROW.reach]).toBe(0);
		expect(FARM_ROW.apart).toBeGreaterThan(FARM_BED.width);
		for (const piece of FARM_YARD) {
			expect(piece.at[2]).toBeLessThan(-1);
		}
	});

	test("every soil tier has its colour, and one more sack than the last", () => {
		expect(FARM_SOILS.length).toBe(FARM_SOIL_TINTS.length);
		expect(new Set(FARM_SOIL_TINTS).size).toBe(FARM_SOILS.length);
		expect(FARM_SOIL_SACKS.length).toBe(FARM_SOILS.length - 1);
	});

	test("a crop the farm does not know grows as squash", () => {
		expect(cropPieces("mystery", 2)).toEqual(cropPieces("squash", 2));
	});
});
