import { describe, expect, test } from "bun:test";

import { styledName } from "./item-styles";
import { itemTagProblem } from "./item-tag-rules";
import {
	ITEM_TAG_KINDS,
	ITEM_TAGS,
	isTaggableItemType,
	itemTagKind,
	namedOr,
	quoted,
	realNameLine,
} from "./item-tags";

describe("naming and description tags (#1358)", () => {
	test("no tool type is taken for a chat Name Tag", () => {
		for (const kind of ITEM_TAG_KINDS) {
			const { type } = ITEM_TAGS[kind];
			expect(type.includes("Name Tag")).toBe(false);
			expect(itemTagKind(type)).toBe(kind);
		}
		expect(itemTagKind("Name Tag")).toBeNull();
		expect(itemTagKind(null)).toBeNull();
	});

	test("a custom name takes the place of the name and its level, in quotes", () => {
		const styles = {
			level: 5,
			offered: ["level" as const],
			picked: ["level" as const],
		};
		expect(quoted("Bob")).toBe('"Bob"');
		expect(namedOr("Party Hat", "Bob")).toBe('"Bob"');
		expect(namedOr("Party Hat", null)).toBe("Party Hat");
		expect(styledName("Architect", styles, "Bob")).toBe('"Bob"');
		expect(styledName("Architect", styles, null)).toBe("Architect Lv 5");
		expect(realNameLine("Party Hat")).toBe("Item: Party Hat");
	});

	test("each tag has its own length limit", () => {
		expect(itemTagProblem("name", "a".repeat(40))).toBeNull();
		expect(itemTagProblem("name", "a".repeat(41))).toBe(
			"Use up to 40 characters."
		);
		expect(itemTagProblem("description", "a".repeat(80))).toBeNull();
		expect(itemTagProblem("description", "a".repeat(81))).toBe(
			"Use up to 80 characters."
		);
	});

	test("a text is trimmed first and must say something", () => {
		expect(itemTagProblem("name", "  Old Faithful  ")).toBeNull();
		expect(itemTagProblem("name", "   ")).not.toBeNull();
	});

	test("staff imitation, adverts and markup are refused", () => {
		for (const text of [
			"Admin",
			"Free items at example.com",
			"<b>Bob</b>",
			"100% Bob",
			"{red}Bob",
		]) {
			expect(itemTagProblem("name", text)).not.toBeNull();
			expect(itemTagProblem("description", text)).not.toBeNull();
		}
	});

	test("items that are used up take no tag", () => {
		for (const type of ["Player Title", "Weapon", "Trail", "Name Tag"]) {
			expect(isTaggableItemType(type)).toBe(true);
		}
		for (const type of [
			"Chest",
			"Consumable",
			"Description Tag",
			"Naming Tag",
			"Paint Can",
			"Pet",
			"Pet Egg",
			"Pet Food",
			"",
			null,
		]) {
			expect(isTaggableItemType(type)).toBe(false);
		}
	});
});
