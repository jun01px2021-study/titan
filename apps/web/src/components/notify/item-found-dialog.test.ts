/// <reference types="bun" />
// The new items window's tiles and headings (#1963).
import { describe, expect, test } from "bun:test";
import {
	type FoundItem,
	groupFound,
	sourceSections,
} from "./item-found-dialog";

let n = 0;
const item = (facts: Partial<FoundItem>): FoundItem => {
	n += 1;
	return {
		id: `e${n}`,
		image: null,
		itemId: `i${n}`,
		method: "reward",
		name: "Rare Chest",
		quality: "Rare",
		...facts,
	};
};
const level = (number: number) => ({
	earned: { kind: "level-up" as const, numbers: [number] },
});

describe("groupFound", () => {
	test("counts identical items of one source, and never merges two sources", () => {
		const groups = groupFound([
			item(level(42)),
			item(level(42)),
			item(level(43)),
			item({}),
		]);
		expect(groups.map((g) => g.ids.length)).toEqual([2, 1, 1]);
	});
});

describe("sourceSections", () => {
	test("one section per source, the rarest first, counting every copy", () => {
		const sections = sourceSections(
			groupFound([
				item({ ...level(42), name: "Hat", quality: "Common" }),
				item(level(42)),
				item(level(42)),
				item({
					earned: { kind: "contract", name: "Rocket Man" },
					name: "Crown",
					quality: "Legendary",
				}),
			])
		);
		expect(
			sections.map(({ count, first, tiles }) => [count, first, tiles.length])
		).toEqual([
			[1, 0, 1],
			[3, 1, 2],
		]);
		expect(sections[0]?.item.name).toBe("Crown");
		expect(sections[1]?.tiles.map((t) => t.item.name)).toEqual([
			"Rare Chest",
			"Hat",
		]);
	});

	test("gifts sit under their sender, unknown ones under how they came", () => {
		const sections = sourceSections(
			groupFound([
				item({ from: "Dana", method: "gift" }),
				item({ from: "Alex", method: "gift" }),
				item({}),
				item({ name: "Hat" }),
			])
		);
		expect(sections.map((s) => s.count).sort()).toEqual([1, 1, 2]);
	});
});
