// Which of several copies of a worn title or name tag is shown.
import { describe, expect, test } from "bun:test";

import { wornBefore } from "./worn-copy";

const early = new Date("2026-12-01T00:00:00Z");
const late = new Date("2026-12-02T00:00:00Z");
const paint = (at: Date) => ({ at, key: "pink-as-hell", spec: "FF69B4" });

describe("wornBefore", () => {
	test("an Unusual copy comes first, whatever else was changed", () => {
		const resized = { titleSize: { at: late, percent: 150 } };
		expect(wornBefore({ unusual: 13 }, resized)).toBe(true);
		expect(wornBefore(resized, { unusual: 13 })).toBe(false);
	});

	test("then one with a style (#1678)", () => {
		const resized = { titleSize: { at: late, percent: 150 } };
		expect(wornBefore({ styles: ["level"] }, resized)).toBe(true);
		expect(wornBefore(resized, { styles: ["level"] })).toBe(false);
		expect(wornBefore({ styles: ["level"] }, { unusual: 13 })).toBe(false);
	});

	test("then the copy painted or resized last (#1357, #1676)", () => {
		const painted = { paint: paint(early) };
		const resized = { titleSize: { at: late, percent: 80 } };
		expect(wornBefore(resized, painted)).toBe(true);
		expect(wornBefore(painted, resized)).toBe(false);
		expect(wornBefore({ paint: paint(late) }, painted)).toBe(true);
	});

	test("a changed copy before an untouched one, and the first of two untouched ones", () => {
		expect(wornBefore({ titleSize: { at: early, percent: 80 } }, {})).toBe(
			true
		);
		expect(wornBefore({}, {})).toBe(false);
	});
});
