import { describe, expect, test } from "bun:test";

import { stepRules } from "./step-rules";

describe("the mode tags of a campaign goal (#1986)", () => {
	test("a goal that counts in any mode has none", () => {
		expect(
			stepRules({ filter: { gamemodes: { any: ["*"] }, v: 1 } })
		).toBeUndefined();
	});

	test("its other rules stay", () => {
		const rules = stepRules({
			filter: {
				gamemodes: { any: ["*"] },
				self: { classes: ["medic"] },
				v: 1,
			},
		});
		expect(rules?.modes).toEqual([]);
		expect(rules?.classes).toEqual(["medic"]);
	});

	test("a goal with a real mode keeps it", () => {
		expect(
			stepRules({ filter: { gamemodes: { any: ["*mvm*"] }, v: 1 } })?.modes
		).toEqual(["*mvm*"]);
	});
});
