import { describe, expect, test } from "bun:test";

import {
	DEFENCE_CROP_IDS,
	DEFENCE_ROBOT_IDS,
} from "@hype/contracts/farm-defence-rules";

import { CROP_LOOKS, ROBOT_LOOKS } from "./defence-3d-spec";

describe("what the field is made of", () => {
	test("every crop looks different at each level", () => {
		for (const id of DEFENCE_CROP_IDS) {
			const looks = CROP_LOOKS[id].map(({ pieces }) => JSON.stringify(pieces));
			expect(new Set(looks).size).toBe(3);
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
