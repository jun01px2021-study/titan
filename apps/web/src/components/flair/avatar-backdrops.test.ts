import { describe, expect, test } from "bun:test";
import {
	AVATAR_BACKDROP_IDS,
	AVATAR_PAINTS,
} from "@hype/contracts/avatar-choice";

import { backdropName, backdropStyle, backdropTones } from "./avatar-backdrops";

describe("titan 3D avatar backdrops", () => {
	test("each has its own name", () => {
		const names = AVATAR_BACKDROP_IDS.map(backdropName);
		expect(new Set(names).size).toBe(names.length);
	});

	test("the team wall follows the team, the others do not", () => {
		expect(backdropTones("team", "red")).not.toEqual(
			backdropTones("team", "blu")
		);
		for (const id of AVATAR_BACKDROP_IDS.filter((name) => name !== "team")) {
			expect(backdropTones(id, "red")).toEqual(backdropTones(id, "blu"));
		}
	});

	test("the accent is the player's own, a paint keeps its tones", () => {
		expect(backdropTones("accent", "red").mid).toBe("var(--brand)");
		for (const paint of AVATAR_PAINTS) {
			expect(backdropTones(paint.id, "red").mid).toBe(paint.base);
			expect(backdropStyle(paint.id, "red").backgroundImage).toContain(
				paint.glow
			);
		}
	});
});
