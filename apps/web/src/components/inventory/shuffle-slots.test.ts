/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { lockGroups } from "./shuffle-slots";

describe("lockGroups", () => {
	const slots = [
		{ group: "Looks", slot: 10 },
		{ group: "Looks", slot: 11 },
		{ group: "Sounds", slot: 20 },
	];

	test("counts the locked slots of each group (#2024)", () => {
		expect(lockGroups(slots, [11, 999])).toEqual([
			{ group: "Looks", ids: [10, 11], locked: 1 },
			{ group: "Sounds", ids: [20], locked: 0 },
		]);
	});
});
