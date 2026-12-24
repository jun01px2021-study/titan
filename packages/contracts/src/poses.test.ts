import { describe, expect, test } from "bun:test";

import {
	isPoseKind,
	listedKind,
	POSE_GROUPS,
	POSE_KINDS,
	poseGroupOf,
	poseKindsOf,
} from "./poses";
import { priceCents, WARDROBE } from "./wardrobe-catalog";

describe("poses (#1968)", () => {
	test("every stored kind is in one group", () => {
		expect(POSE_GROUPS.flatMap(({ kinds }) => kinds)).toEqual([...POSE_KINDS]);
		expect(poseGroupOf("stance")?.id).toBe("still");
		expect(poseGroupOf("avatar")?.id).toBe("moving");
		expect(poseGroupOf("unusual")).toBeUndefined();
	});

	test("a group has one price", () => {
		const prices = ({ kinds }: (typeof POSE_GROUPS)[number]) => [
			...new Set(
				WARDROBE.filter(({ kind }) => kinds.some((k) => k === kind)).map(
					priceCents
				)
			),
		];
		expect(POSE_GROUPS.map(prices)).toEqual([[1800], [6000]]);
	});

	test("lists show the three as one kind, the others as they are", () => {
		expect(["stance", "taunt", "avatar", "hat"].map(listedKind)).toEqual([
			"pose",
			"pose",
			"pose",
			"hat",
		]);
		expect(isPoseKind("pose")).toBe(false);
		expect(isPoseKind(null)).toBe(false);
	});

	test("the kinds behind a filter", () => {
		expect(poseKindsOf("pose")).toEqual(POSE_KINDS);
		expect(poseKindsOf("still")).toEqual(["stance"]);
		expect(poseKindsOf("moving")).toEqual(["taunt", "avatar"]);
		expect(poseKindsOf("hat")).toEqual([]);
	});
});
