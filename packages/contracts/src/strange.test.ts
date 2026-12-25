import { describe, expect, test } from "bun:test";

import { isTaggableItemType } from "./item-tags";
import {
	nextStrangeRank,
	STRANGE_RANKS,
	strangeLine,
	strangePrefix,
	strangeRank,
} from "./strange";
import {
	isStrangeableItemType,
	STRANGE_TOOL_KINDS,
	STRANGE_TOOLS,
	strangeToolKind,
} from "./strange-tools";

describe("Strange ranks (#316)", () => {
	test("follow TF2's counts", () => {
		expect(strangeRank(0)).toBe("Strange");
		expect(strangeRank(9)).toBe("Strange");
		expect(strangeRank(10)).toBe("Unremarkable");
		expect(strangeRank(999)).toBe("Totally Ordinary");
		expect(strangeRank(1000)).toBe("Face-Melting");
		expect(strangeRank(1_000_000)).toBe("Hale's Own");
	});

	test("are in order, and each knows the next one", () => {
		const counts = STRANGE_RANKS.map((rank) => rank.from);
		expect(counts).toEqual([...counts].sort((a, b) => a - b));
		expect(nextStrangeRank(1234)).toEqual({
			from: 1500,
			name: "Rage-Inducing",
		});
		expect(nextStrangeRank(8500)).toBeNull();
	});

	test("are read before the name, except on a copy with a name of its own", () => {
		expect(strangeLine({ kills: 1234 })).toBe("Face-Melting, Kills: 1,234");
		expect(strangePrefix({ kills: 1234 })).toBe("Face-Melting ");
		expect(strangePrefix({ kills: 1234 }, "Old Faithful")).toBe("");
		expect(strangePrefix(null)).toBe("");
	});
});

describe("Strange tools (#1358)", () => {
	test("work on what you equip and keep, and not on each other", () => {
		for (const type of [
			"Trail",
			"Player Title",
			"Name Tag",
			"Hud Title",
			"Medal",
			"Pet",
		]) {
			expect(isStrangeableItemType(type)).toBe(true);
		}
		for (const type of [
			"Consumable",
			"Weapon",
			"Paint Can",
			"Naming Tag",
			"Epic Chest",
			"Pet Egg",
			"Pet Food",
			null,
			...STRANGE_TOOL_KINDS.map((kind) => STRANGE_TOOLS[kind].type),
		]) {
			expect(isStrangeableItemType(type)).toBe(false);
		}
	});

	test("are known by their type and take no name", () => {
		for (const kind of STRANGE_TOOL_KINDS) {
			expect(strangeToolKind(STRANGE_TOOLS[kind].type)).toBe(kind);
			expect(isTaggableItemType(STRANGE_TOOLS[kind].type)).toBe(false);
		}
		expect(strangeToolKind("Miscellaneous")).toBeNull();
	});
});
