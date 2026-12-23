/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { setNote } from "./set-note";

const SET = {
	blocked: null,
	copiesNeeded: 200,
	rarity: "Holy",
	target: { name: "Fire Trail" },
} as const;

describe("the line under an unopened Chemistry Set", () => {
	test("says what it takes and gives", () => {
		expect(setNote(SET)).toBe("Takes 200 copies, gives one Holy Fire Trail.");
	});

	test("says why it cannot be started", () => {
		expect(setNote({ ...SET, blocked: "ALREADY_ACTIVE" })).toBe(
			"This set is already on your bench."
		);
		expect(setNote({ ...SET, blocked: "TOO_MANY_ACTIVE" })).toContain(
			"Your bench is full"
		);
	});
});
