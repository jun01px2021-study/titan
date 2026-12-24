import { describe, expect, test } from "bun:test";
import { isLookalike, LOOKALIKE_IDS, sameLookAs } from "./pose-lookalikes";
import { isPoseKind } from "./poses";
import { wardrobeKindOf } from "./wardrobe-catalog";

describe("the poses that are not sold any more", () => {
	test("each is a pose, and what looks the same is still on sale", () => {
		expect(LOOKALIKE_IDS.length).toBeGreaterThan(0);
		for (const id of LOOKALIKE_IDS) {
			expect(isPoseKind(wardrobeKindOf(id) ?? "")).toBe(true);
			expect(sameLookAs(id).length).toBeGreaterThan(0);
			for (const kept of sameLookAs(id)) {
				expect(isPoseKind(wardrobeKindOf(kept) ?? "")).toBe(true);
				expect(isLookalike(kept)).toBe(false);
			}
		}
	});

	test("every other item is none of them", () => {
		for (const id of ["stance-1", "unusual-34", "taunt-463", "toString"]) {
			expect(isLookalike(id)).toBe(false);
			expect(sameLookAs(id)).toEqual([]);
		}
	});
});
