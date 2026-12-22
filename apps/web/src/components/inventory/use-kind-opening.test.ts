/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { kindOpening, nextOfKind } from "./use-kind-opening";

const row = (id: string, itemId: string) => ({ id, itemId });

describe("opening from a chest's inspect window", () => {
	test("one opens that very chest, several open its kind", () => {
		const chest = row("a1", "rare");
		expect(kindOpening(chest, 1)).toEqual({
			pick: { ids: ["a1"] },
			reelChestId: "a1",
		});
		expect(kindOpening(chest, 25)).toEqual({
			pick: { count: 25, itemId: "rare" },
			reelChestId: "a1",
		});
	});

	test("Open another stays with the kind and skips what was just opened", () => {
		const list = {
			items: [row("e1", "epic"), row("a1", "rare"), row("a2", "rare")],
			kinds: [
				{ count: 1, itemId: "epic" },
				{ count: 2, itemId: "rare" },
			],
		};
		expect(nextOfKind("rare", list, new Set(["a1"]))).toEqual({
			pick: { ids: ["a2"] },
			reelChestId: "a2",
		});
		expect(nextOfKind("other", list, new Set())).toBeUndefined();
	});

	test("a kind past the drawn page opens by count, without a reel", () => {
		const list = {
			items: [row("e1", "epic")],
			kinds: [{ count: 9, itemId: "rare" }],
		};
		expect(nextOfKind("rare", list, new Set())).toEqual({
			pick: { count: 1, itemId: "rare" },
		});
	});
});
