// Pet titles (#1949): the item type, its words and colour, and the titles a
// pet earns by itself.
//
// Run: bun test src/pets/titles.test.ts
import { describe, expect, test } from "bun:test";

import { isBuildingTitleItemType } from "../building-titles";
import { isPetType } from "../pets";
import { isTitleItemType, titleColourCode } from "../player-titles";
import { setPetTitleRequestSchema } from "./api-schemas";
import {
	earnedPetTitles,
	isPetEarnedTitleKey,
	PET_EARNED_TITLE_KEYS,
	PET_EARNED_TITLES,
	PET_HOURS_TITLE_XP,
	wornEarnedTitle,
} from "./earned-titles";
import { PET_LEVEL_MAX, petLevel } from "./perks";
import { isPetTitleItemType, petTitleText } from "./title-item";

const COLOUR = /^[0-9A-F]{6}$/;

describe("the item type", () => {
	test("is neither a pet, nor a player's or a building's title", () => {
		expect(isPetTitleItemType("Pet Title")).toBe(true);
		expect(isPetTitleItemType("Limited Pet Title")).toBe(true);
		expect(isPetType("Pet Title")).toBe(false);
		expect(isTitleItemType("Pet Title")).toBe(false);
		expect(isBuildingTitleItemType("Pet Title")).toBe(false);
		for (const type of ["Pet", "Player Title", "Hud Title", "", null]) {
			expect(isPetTitleItemType(type)).toBe(false);
		}
	});

	test("shows its name without the prefix, in its own colour", () => {
		expect(petTitleText("Pet Title: Pocket Medic")).toBe("Pocket Medic");
		expect(petTitleText("Pocket Medic")).toBe("Pocket Medic");
		expect(titleColourCode({ function: "e7b53b", type: "Pet Title" })).toBe(
			"E7B53B"
		);
		expect(titleColourCode({ function: "red", type: "Pet Title" })).toBeNull();
	});
});

describe("earned titles", () => {
	test("each has words, a colour and a reason, none twice", () => {
		const all = PET_EARNED_TITLE_KEYS.map((key) => PET_EARNED_TITLES[key]);
		expect(new Set(all.map(({ text }) => text)).size).toBe(all.length);
		for (const { colour, how, text } of all) {
			expect(colour).toMatch(COLOUR);
			expect(how).not.toBe("");
			// The game holds 63 bytes of it.
			expect(text.length).toBeLessThanOrEqual(63);
		}
		expect(isPetEarnedTitleKey("level-10")).toBe(true);
		expect(isPetEarnedTitleKey("level-11")).toBe(false);
	});

	test("follow from what the pet did, so an old pet has them too", () => {
		expect(earnedPetTitles({ xp: 0 })).toEqual([]);
		const top = [...new Array(PET_HOURS_TITLE_XP).keys()].find(
			(xp) => petLevel(xp) === PET_LEVEL_MAX
		);
		expect(earnedPetTitles({ xp: (top ?? 0) - 1 })).toEqual([]);
		expect(earnedPetTitles({ xp: top ?? 0 })).toEqual(["level-10"]);
		expect(earnedPetTitles({ xp: PET_HOURS_TITLE_XP })).toEqual([
			"level-10",
			"hours-100",
		]);
		expect(earnedPetTitles({ earned: ["first-mythic"], xp: 0 })).toEqual([
			"first-mythic",
		]);
	});

	test("one is worn only by a pet that has it", () => {
		expect(wornEarnedTitle({ title: "level-10", xp: 0 })).toBeNull();
		expect(wornEarnedTitle({ xp: PET_HOURS_TITLE_XP })).toBeNull();
		expect(
			wornEarnedTitle({ title: "hours-100", xp: PET_HOURS_TITLE_XP })
		).toEqual({ ...PET_EARNED_TITLES["hours-100"], key: "hours-100" });
		expect(
			wornEarnedTitle({ title: "gone", xp: PET_HOURS_TITLE_XP })
		).toBeNull();
	});
});

test("a pet wears one title: an item or an earned one", () => {
	const id = "0123456789abcdef01234567";
	const ok = (body: unknown) =>
		setPetTitleRequestSchema.safeParse(body).success;
	expect(ok({ earned: null, id })).toBe(true);
	expect(ok({ earned: "level-10", id: null })).toBe(true);
	expect(ok({ earned: null, id: null })).toBe(true);
	expect(ok({ earned: "level-10", id })).toBe(false);
	expect(ok({ earned: "boss", id: null })).toBe(false);
	expect(ok({ earned: null, id: "nope" })).toBe(false);
});
