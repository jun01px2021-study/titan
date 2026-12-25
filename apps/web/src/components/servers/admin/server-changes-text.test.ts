import { describe, expect, test } from "bun:test";

import { changeText, undoText } from "./server-changes-text";

describe("the words of a change of servers", () => {
	test("says only what happened", () => {
		expect(changeText({ off: [], on: ["Dustbowl", "MvM 2"] })).toBe(
			"Put on Dustbowl, MvM 2."
		);
		expect(changeText({ off: ["Koth"], on: [] })).toBe("Taken off Koth.");
		expect(changeText({ off: ["Koth"], on: ["MvM 2"] })).toBe(
			"Put on MvM 2. Taken off Koth."
		);
	});

	test("says what the undo does to each server", () => {
		expect(undoText({ off: ["Koth"], on: ["MvM 2"] }, "map pool")).toBe(
			"MvM 2: back on the map pool from before, or on none. Koth: back on this map pool. Servers read it at their next map change."
		);
		expect(undoText({ off: ["Koth"], on: [] }, "template")).toBe(
			"Koth: back on this template. Servers read it at their next map change."
		);
	});
});
