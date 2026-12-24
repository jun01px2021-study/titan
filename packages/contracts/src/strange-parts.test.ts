import { describe, expect, test } from "bun:test";

import {
	DEFAULT_STRANGE_PARTS,
	MAX_STRANGE_PARTS,
	ROBOTS_DESTROYED,
	STRANGE_PARTS,
	strangePart,
	strangePartsOf,
} from "./strange-parts";

describe("Strange Parts", () => {
	test("each part once, by name", () => {
		const names = STRANGE_PARTS.map((part) => part.name.toLowerCase());
		const types = new Set(STRANGE_PARTS.map((part) => part.type));
		expect(types.size).toBe(STRANGE_PARTS.length);
		expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, "en")));
	});

	test("a new Strange weapon counts robots, an empty list counts nothing", () => {
		expect(strangePartsOf(undefined)).toEqual(DEFAULT_STRANGE_PARTS);
		expect(strangePart(ROBOTS_DESTROYED)?.name).toBe("Robots Destroyed");
		expect(DEFAULT_STRANGE_PARTS).toEqual([ROBOTS_DESTROYED]);
		expect(strangePartsOf([])).toEqual([]);
		expect(strangePartsOf([82, 21])).toEqual([82, 21]);
		expect(DEFAULT_STRANGE_PARTS.length).toBeLessThanOrEqual(MAX_STRANGE_PARTS);
	});

	test("kills themselves and cosmetic counters are no parts", () => {
		expect(strangePart(0)).toBeUndefined();
		expect(strangePart(81)).toBeUndefined();
	});
});
