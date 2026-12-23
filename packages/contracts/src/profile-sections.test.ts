import { describe, expect, test } from "bun:test";

import {
	isDefaultSections,
	orderedSections,
	PROFILE_SECTION_TITLES,
	PROFILE_SECTIONS,
} from "./profile-sections";

describe("profile sections", () => {
	test("nothing saved is the default order, Featured Items first", () => {
		for (const saved of [undefined, null, []]) {
			expect(orderedSections(saved)).toEqual([...PROFILE_SECTIONS]);
		}
		expect(PROFILE_SECTIONS[0]).toBe("featured-items");
	});

	test("a saved order shows as it is", () => {
		const saved = [...PROFILE_SECTIONS].reverse();
		expect(orderedSections(saved)).toEqual(saved);
	});

	test("a section made later stands after the one it follows by default", () => {
		const saved = ["bans", "status", "medals", "featured-items"];
		const order = orderedSections(saved);
		expect(order).toHaveLength(PROFILE_SECTIONS.length);
		expect(order[order.indexOf("featured-items") + 1]).toBe("couple");
		expect(order[order.indexOf("status") + 1]).toBe("staff-progress");
		// What was saved keeps its own order.
		expect(order.filter((id) => saved.includes(id))).toEqual([
			"bans",
			"status",
			"medals",
			"featured-items",
		]);
	});

	test("without a saved first section, the first one leads", () => {
		expect(orderedSections(["bans", "status"])[0]).toBe("featured-items");
	});

	test("unknown ids and repeats are left out", () => {
		const order = orderedSections(["status", "gone", "status"]);
		expect(order).toHaveLength(PROFILE_SECTIONS.length);
		expect(new Set(order).size).toBe(order.length);
	});

	test("the default order is known, and every section has a name", () => {
		expect(isDefaultSections(PROFILE_SECTIONS)).toBe(true);
		expect(isDefaultSections([...PROFILE_SECTIONS].reverse())).toBe(false);
		expect(isDefaultSections([])).toBe(false);
		expect(Object.keys(PROFILE_SECTION_TITLES).sort()).toEqual(
			[...PROFILE_SECTIONS].sort()
		);
	});
});
