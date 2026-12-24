import { describe, expect, test } from "bun:test";

import { clipTitle } from "../src/clip-title";

const read = (cls: string, name: string, title: string) =>
	clipTitle(cls, { name, title });

describe("clipTitle", () => {
	test("a weapon's own set goes by the weapon", () => {
		expect(read("heavy", "stand_item1", "Stand, item1")).toBe(
			"Stand, Sandvich"
		);
		expect(read("sniper", "run_item2", "Run, item2")).toBe("Run, Huntsman");
		expect(read("spy", "crouch_pda", "Crouch, pda")).toBe(
			"Crouch, Disguise Kit"
		);
		expect(read("engineer", "crouch_pda", "Crouch, pda")).toBe("Crouch, PDA");
		expect(read("medic", "swim_melee_allclass", "Swim, melee_allclass")).toBe(
			"Swim, all-class melee"
		);
	});

	test("a numbered taunt goes by its name", () => {
		expect(read("scout", "taunt02", "Taunt 02")).toBe("Pistol taunt");
		expect(read("sniper", "taunt02", "Taunt 02")).toBe("SMG taunt");
		expect(read("medic", "taunt07", "Taunt 07")).toBe("Thriller");
	});

	test("a title people can read stays", () => {
		expect(read("heavy", "stand_melee", "Stand, melee")).toBe("Stand, melee");
		expect(read("heavy", "conga", "Conga")).toBe("Conga");
		expect(read("heavy", "rps_start", "Rock, Paper, Scissors")).toBe(
			"Rock, Paper, Scissors"
		);
	});
});
