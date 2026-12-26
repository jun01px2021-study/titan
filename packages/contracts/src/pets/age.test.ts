import { describe, expect, test } from "bun:test";

import {
	isBabyPet,
	isPetBirthday,
	petAgeDays,
	petAgeText,
	petAgeWords,
	petAgeYears,
	petBirthdayText,
	petGrownAt,
} from "./age";

const at = (text: string): Date => new Date(`${text}Z`);
const BORN = at("2026-12-14T15:30:00");

describe("a baby pet (#2017)", () => {
	test("is an adult three days after it hatched, to the second", () => {
		const grown = petGrownAt(BORN);
		expect(grown).toEqual(at("2026-12-17T15:30:00"));
		expect(isBabyPet(grown, BORN)).toBe(true);
		expect(isBabyPet(grown, at("2026-12-17T15:29:59"))).toBe(true);
		expect(isBabyPet(grown, grown)).toBe(false);
	});

	test("a pet from before ages is an adult", () => {
		expect(isBabyPet(undefined, BORN)).toBe(false);
		expect(isBabyPet(null, BORN)).toBe(false);
	});
});

describe("the age of a pet", () => {
	test("counts days by the calendar, like its birthday, and never below 0", () => {
		expect(petAgeDays(BORN, at("2026-12-14T23:59:59"))).toBe(0);
		expect(petAgeDays(BORN, at("2026-12-15T00:00:00"))).toBe(1);
		expect(petAgeDays(BORN, at("2026-12-01T00:00:00"))).toBe(0);
	});

	test("reads in plain words", () => {
		expect(petAgeText(BORN, at("2026-12-14T23:00:00"))).toBe("Hatched today");
		expect(petAgeText(BORN, at("2026-12-15T16:00:00"))).toBe("1 day old");
		expect(petAgeText(BORN, at("2026-12-26T16:00:00"))).toBe("12 days old");
		expect(petAgeText(BORN, at("2027-12-13T23:59:59"))).toBe("364 days old");
		expect(petAgeText(BORN, at("2027-12-14T00:00:00"))).toBe("1 year old");
		expect(petAgeText(BORN, at("2029-01-01T00:00:00"))).toBe("2 years old");
	});
});

describe("the age as a pet's card tells it", () => {
	const grownAt = petGrownAt(BORN);

	test("says when it is a baby and when it is its birthday", () => {
		const words = (now: string) =>
			petAgeWords({ born: BORN, grownAt }, at(now));
		expect(words("2026-12-14T16:00:00")).toBe("Hatched today, a baby");
		expect(words("2026-12-16T16:00:00")).toBe("2 days old, a baby");
		expect(words("2026-12-17T16:00:00")).toBe("3 days old");
		expect(words("2027-12-14T09:00:00")).toBe("1 year old, birthday today");
	});

	test("a pet from before ages is never a baby", () => {
		expect(petAgeWords({ born: BORN }, BORN)).toBe("Hatched today");
	});
});

describe("the birthday of a pet", () => {
	test("reads as a day and a month, by UTC", () => {
		expect(petBirthdayText(BORN)).toBe("14 December");
		expect(petBirthdayText(at("2026-01-01T00:00:00"))).toBe("1 January");
		expect(petBirthdayText(at("2026-01-31T23:59:59"))).toBe("31 January");
	});

	test("is one whole day a year, and not the day it hatched", () => {
		expect(isPetBirthday(BORN, at("2026-12-14T20:00:00"))).toBe(false);
		expect(isPetBirthday(BORN, at("2027-12-13T23:59:59"))).toBe(false);
		expect(isPetBirthday(BORN, at("2027-12-14T00:00:00"))).toBe(true);
		expect(isPetBirthday(BORN, at("2027-12-14T23:59:59"))).toBe(true);
		expect(isPetBirthday(BORN, at("2027-12-15T00:00:00"))).toBe(false);
	});

	test("29 February is on the 28th in a year without one", () => {
		const leap = at("2028-02-29T10:00:00");
		expect(isPetBirthday(leap, at("2029-02-28T12:00:00"))).toBe(true);
		expect(isPetBirthday(leap, at("2029-03-01T12:00:00"))).toBe(false);
		expect(isPetBirthday(leap, at("2032-02-28T12:00:00"))).toBe(false);
		expect(isPetBirthday(leap, at("2032-02-29T12:00:00"))).toBe(true);
		expect(petAgeYears(leap, at("2029-02-28T00:00:00"))).toBe(1);
	});
});
