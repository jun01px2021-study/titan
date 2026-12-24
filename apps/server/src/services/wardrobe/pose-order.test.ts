import { describe, expect, test } from "bun:test";
import { isLookalike } from "@hype/contracts/pose-lookalikes";
import { isPoseKind } from "@hype/contracts/poses";
import { WARDROBE, wardrobeKindOf } from "@hype/contracts/wardrobe-catalog";

import { inPoseOrder } from "./pose-order";
import ORDER from "./pose-order.json";

describe("the order of the poses", () => {
	test("each id once, a pose that is on sale", () => {
		expect(new Set(ORDER).size).toBe(ORDER.length);
		for (const id of ORDER) {
			expect(isPoseKind(wardrobeKindOf(id) ?? "")).toBe(true);
			expect(isLookalike(id)).toBe(false);
		}
		const own = WARDROBE.filter(
			({ id, kind }) => isPoseKind(kind) && !isLookalike(id)
		);
		expect(own.filter(({ id }) => !ORDER.includes(id))).toEqual([]);
	});

	test("effects stay put, the poses follow, a new one last", () => {
		const [first = "", second = ""] = ORDER;
		const item = (id: string) => ({ id, kind: wardrobeKindOf(id) ?? "taunt" });
		const items = ["taunt-99999", second, "unusual-34", first, "unusual-13"];
		expect(inPoseOrder(items.map(item)).map(({ id }) => id)).toEqual([
			"unusual-34",
			"unusual-13",
			first,
			second,
			"taunt-99999",
		]);
	});
});
