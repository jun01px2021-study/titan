import { describe, expect, test } from "bun:test";

import {
	PET_GENDER_LABELS,
	PET_GENDERS,
	petGender,
	petGenderText,
	rollPetGender,
} from "./gender";

const EVEN = new Date("2026-12-24T12:00:00.000Z");
const ODD = new Date("2026-12-24T12:00:00.001Z");

describe("the gender of a pet (#2017)", () => {
	test("half and half, to the ends of the source", () => {
		expect(rollPetGender(() => 0)).toBe("female");
		expect(rollPetGender(() => 0.499_999)).toBe("female");
		expect(rollPetGender(() => 0.5)).toBe("male");
		expect(rollPetGender(() => 0.999_999)).toBe("male");
	});

	test("is the stored one, whenever it hatched", () => {
		for (const born of [EVEN, ODD]) {
			for (const gender of PET_GENDERS) {
				expect(petGender({ born, gender })).toBe(gender);
			}
		}
	});

	test("follows from its birth for a pet from before genders", () => {
		for (const gender of [undefined, null, "", "Male"]) {
			expect(petGender({ born: EVEN, gender })).toBe("female");
			expect(petGender({ born: ODD, gender })).toBe("male");
		}
	});

	test("each has its own sign and word", () => {
		const labels = PET_GENDERS.map((gender) => PET_GENDER_LABELS[gender]);
		expect(new Set(labels.map(({ sign }) => sign)).size).toBe(2);
		expect(PET_GENDERS.map(petGenderText)).toEqual(["♀ Female", "♂ Male"]);
	});
});
