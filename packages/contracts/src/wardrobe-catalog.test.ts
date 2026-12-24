import { describe, expect, test } from "bun:test";

import {
	CREDIT_CENTS_PER_HOUR,
	cleanWardrobe,
	findWardrobeItem,
	formatPlay,
	priceCents,
	progressToward,
	WARDROBE,
	WARDROBE_KINDS,
	wardrobeKindsOff,
} from "./wardrobe-catalog";

describe("wardrobe catalogue", () => {
	test("prices are the agreed ladder (6 credits an hour)", () => {
		expect(CREDIT_CENTS_PER_HOUR).toBe(600);
		const price = {
			avatar: 15_000,
			stance: 1800,
			taunt: 6000,
			unusual: 36_000,
		};
		for (const item of WARDROBE) {
			expect(priceCents(item)).toBe(price[item.kind]);
		}
	});

	test("every shelf is full (#1837), and an id says its kind", () => {
		const count = (kind: string) =>
			WARDROBE.filter((i) => i.kind === kind).length;
		expect(WARDROBE_KINDS.map((kind) => [kind, count(kind)])).toEqual([
			["stance", 20],
			["taunt", 7],
			["avatar", 15],
			["unusual", 20],
		]);
		for (const { clip, id, kind } of WARDROBE) {
			expect(id.startsWith(`${kind}-`)).toBe(true);
			// Whatever moves has a loop; a stance holds still.
			expect(clip === undefined).toBe(kind === "stance");
		}
	});

	test("each has a name and a line of its own, in the site's words", () => {
		expect(new Set(WARDROBE.map((i) => i.name)).size).toBe(WARDROBE.length);
		expect(new Set(WARDROBE.map((i) => i.blurb)).size).toBe(WARDROBE.length);
		for (const { blurb, id } of WARDROBE) {
			expect({ blurb, id }).toEqual({
				blurb: expect.not.stringContaining("—"),
				id,
			});
			expect(blurb.length).toBeLessThanOrEqual(70);
		}
	});

	test("ids are unique and found by id", () => {
		expect(new Set(WARDROBE.map((i) => i.id)).size).toBe(WARDROBE.length);
		expect(findWardrobeItem("taunt-kazotsky")?.name).toBe("Kazotsky Kick");
		expect(findWardrobeItem("nope")).toBeUndefined();
	});

	test("a loadout keeps known items of the right kind only", () => {
		expect(
			cleanWardrobe({
				avatar: "stance-1",
				hat: "hat-party",
				stance: "stance-1",
				taunt: "nope",
				unusual: 13,
			})
		).toEqual({ stance: "stance-1" });
		expect(cleanWardrobe(undefined)).toEqual({});
	});

	test("a stance, a taunt and an avatar replace each other; an effect does not", () => {
		expect(wardrobeKindsOff("stance")).toEqual(["taunt", "avatar"]);
		expect(wardrobeKindsOff("unusual")).toEqual([]);
	});

	test("formatPlay and progressToward", () => {
		expect(formatPlay(3)).toBe("3 h");
		expect(formatPlay(0.75)).toBe("45 m");
		expect(formatPlay(6 + 40 / 60)).toBe("6 h 40 m");
		expect(formatPlay(1250 + 5 / 60)).toBe("1,250 h 5 m");
		expect(formatPlay(162_781_000)).toBe("162.7M h");
		const stance = { kind: "stance" as const };
		expect(progressToward(stance, 900)).toEqual({
			hoursLeft: 1.5,
			percent: 50,
			ready: false,
		});
		expect(progressToward(stance, 5000).ready).toBe(true);
	});
});
