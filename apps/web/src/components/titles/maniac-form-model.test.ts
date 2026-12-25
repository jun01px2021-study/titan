import { describe, expect, test } from "bun:test";
import { MANIAC_DEFAULTS } from "@hype/contracts/maniac";

import {
	activeTime,
	MANIAC_FIELDS,
	settingsOf,
	typedOf,
} from "./maniac-form-model";

describe("the Maniac numbers form", () => {
	test("the saved numbers come back as they were", () => {
		expect(settingsOf(typedOf(MANIAC_DEFAULTS), false)).toEqual(
			MANIAC_DEFAULTS
		);
		expect(settingsOf(typedOf(MANIAC_DEFAULTS), true)?.enabled).toBe(true);
	});

	test("empty, broken and out of range text is refused", () => {
		const typed = typedOf(MANIAC_DEFAULTS);
		for (const text of ["", " ", "x", "1.5", "-1", "9999"]) {
			expect(settingsOf({ ...typed, topPlayers: text }, true)).toBeNull();
		}
	});

	test("no grace at all is allowed", () => {
		const typed = { ...typedOf(MANIAC_DEFAULTS), graceDays: "0" };
		expect(settingsOf(typed, true)?.graceDays).toBe(0);
	});

	test("every number has a field", () => {
		const names = new Set(MANIAC_FIELDS.map((field) => field.name));
		expect(names.size).toBe(Object.keys(typedOf(MANIAC_DEFAULTS)).length);
	});
});

test("active time in minutes, then hours", () => {
	expect(activeTime(45)).toBe("45 min");
	expect(activeTime(600)).toBe("10 h");
	expect(activeTime(630)).toBe("10.5 h");
});
