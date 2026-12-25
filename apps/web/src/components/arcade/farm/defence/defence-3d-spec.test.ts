import { describe, expect, test } from "bun:test";

import {
	DEFENCE_CROP_IDS,
	DEFENCE_ROBOT_IDS,
} from "@hype/contracts/farm-defence-rules";

import { CROP_LOOKS, CROP_WIDTH } from "./defence-3d-crop-looks";
import { ROBOT_LOOKS } from "./defence-3d-spec";

const LEAVES = /plant/;

describe("what the field is made of", () => {
	test("every crop looks different at each level", () => {
		for (const id of DEFENCE_CROP_IDS) {
			const looks = CROP_LOOKS[id].map(({ pieces }) => JSON.stringify(pieces));
			expect(new Set(looks).size).toBe(3);
		}
	});

	test("no crop's leaves reach over the tile beside it", () => {
		for (const id of DEFENCE_CROP_IDS) {
			for (const { at, model, width } of CROP_LOOKS[id].flatMap(
				({ pieces }) => pieces
			)) {
				if (LEAVES.test(model)) {
					const reach = Math.abs(at[0]) + (width ?? 9) / 2;
					expect(reach).toBeLessThanOrEqual(CROP_WIDTH / 2 + 0.01);
				}
			}
		}
	});

	test("the giant is a giant, and every robot breaks into pieces", () => {
		const { giant, heavy } = ROBOT_LOOKS;
		expect(giant.scale).toBeGreaterThan(heavy.scale * 1.4);
		expect(giant.spec.giant).toBe(true);
		for (const id of DEFENCE_ROBOT_IDS) {
			expect(ROBOT_LOOKS[id].gibs.length).toBeGreaterThan(3);
		}
	});
});
