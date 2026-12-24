import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { weaponWear, wearWords } from "./weapon-wear";
import { weaponWearSchema } from "./weapon-wear-schema";

/** The wear of a robot's weapon (400 when full) with this much left. */
const wearOf = (durability?: number) => {
	const wear = weaponWear({ durability, source: "robot" });
	if (!wear) {
		throw new Error("a robot's weapon wears");
	}
	return wear;
};

describe("the wear of a custom weapon", () => {
	test("is a TF2 name and a percentage up to full durability", () => {
		expect(wearWords(wearOf(212))).toBe("Field-Tested, 212 of 400");
		expect(wearOf(212).percent).toBe(53);
		expect(wearOf(1).percent).toBe(1);
		expect(wearOf()).toEqual(wearOf(400));
		expect(wearOf()).toMatchObject({ name: "Factory New", percent: 100 });
		expect(wearOf(0)).toMatchObject({ name: "Broken", percent: 0 });
		expect(weaponWear({ durability: 5, source: "legend" })).toBeNull();
	});

	test("is Reinforced over it, at most 200% (#1844)", () => {
		expect(wearWords(wearOf(600))).toBe("Reinforced · 150%");
		expect(wearOf(401).name).toBe("Reinforced");
		expect(wearOf(5000)).toMatchObject({ left: 800, percent: 200 });
		for (const left of [0, 1, 400, 600, 5000]) {
			expect(weaponWearSchema.safeParse(wearOf(left)).success).toBe(true);
		}
	});
});

test("the files every item tile reads do not load zod", () => {
	for (const file of ["weapon-wear.ts", "weapon-kits.ts"]) {
		const source = readFileSync(join(import.meta.dir, file), "utf8");
		expect(source).not.toContain('from "zod"');
	}
});
