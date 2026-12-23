// The shop text of a workshop item submission is stored with LF line breaks
// once (#1257), the form the store item keeps when the submission is
// accepted into the shop. Pure: no database.
import { describe, expect, test } from "bun:test";

import { fieldsOf, type SubmissionInput } from "./submission-fields";

const THREE_LINES = "Line one\nLine two\nLine three";

const input = (
	itemDescription: string,
	type: SubmissionInput["type"] = "Item"
): SubmissionInput => ({
	creator: true,
	description: "About my item",
	file: "",
	itemDescription,
	itemImage: "",
	itemName: "Quokka Tag",
	itemPrice: 0,
	itemRarity: "Rare",
	itemType: "Name Tag",
	mapTypes: [],
	missionTypes: [],
	nametagColor: "E7B53B",
	screenshots: [],
	source: "",
	tags: [],
	thumbnail: "",
	title: "Quokka Tag",
	type,
	weaponClass: [],
	weaponDescription: "",
	weaponImage: "",
	weaponName: "",
	weaponRarity: "",
	weaponSlot: "",
	weaponStats: [],
});

describe("workshop item description (#1257)", () => {
	test("a 3-line LF description is stored as it is", () => {
		expect(fieldsOf(input(THREE_LINES)).itemDescription).toBe(THREE_LINES);
	});

	test("CRLF and escaped \\n are stored as one LF each", () => {
		expect(
			fieldsOf(input("Line one\r\nLine two\r\nLine three")).itemDescription
		).toBe(THREE_LINES);
		expect(
			fieldsOf(input(String.raw`Line one\nLine two\nLine three`))
				.itemDescription
		).toBe(THREE_LINES);
	});

	test("more than one empty line in a row is cut to one", () => {
		expect(fieldsOf(input("Top\r\n\r\n\r\n\r\nBottom")).itemDescription).toBe(
			"Top\n\nBottom"
		);
	});

	test("a submission that is not an item keeps no shop text", () => {
		expect(fieldsOf(input(THREE_LINES, "Map")).itemDescription).toBe("");
	});
});
