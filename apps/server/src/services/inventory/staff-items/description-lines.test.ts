// A multi-line item description through the staff write path, without the
// database (#1257): the editor save, the draft and the shop listing of an
// accepted workshop submission, and the released items keep LF line breaks
// once (CRLF and escaped `\n` become one LF, at most 2 in a row).
import { describe, expect, test } from "bun:test";

import { normalizeItemDescription } from "@hype/contracts/item-description";
import type { StaffItemSaveInput } from "@hype/contracts/staff-items";
import { mongoose } from "@hype/db";

import { RELEASED_ITEMS } from "../released-items";
import { splitInput } from "./mutations";
import { draftValues, listingOf } from "./submission";

const THREE_LINES = "Line one\nLine two\nLine three";
const CRLF = "Line one\r\nLine two\r\nLine three";

const submission = (itemDescription: string) => ({
	_id: new mongoose.Types.ObjectId(),
	itemDescription,
	itemFunction: "E7B53B",
	itemImage: "https://img.example/tag.png",
	itemName: "Name Tag: Quokka",
	itemPrice: 42_000,
	itemRarity: "Rare",
	itemType: "Name Tag",
	result: "pending",
	title: "Quokka Tag",
	type: "Item",
	userId: new mongoose.Types.ObjectId(),
});

describe("staff item editor save (#1257)", () => {
	test("splitInput keeps a 3-line LF description", () => {
		const input = { description: THREE_LINES } as StaffItemSaveInput;
		expect(splitInput(input).values.description).toBe(THREE_LINES);
	});

	test("splitInput stores CRLF and escaped \\n as one LF", () => {
		for (const description of [
			CRLF,
			String.raw`Line one\nLine two\r\nLine three`,
		]) {
			const input = { description } as StaffItemSaveInput;
			expect(splitInput(input).values.description).toBe(THREE_LINES);
		}
	});

	test("splitInput leaves a body without a description alone", () => {
		const input = { name: "Test" } as StaffItemSaveInput;
		expect("description" in splitInput(input).values).toBe(false);
	});
});

describe("workshop submission into the shop (#1257)", () => {
	test("the draft of a CRLF submission has LF line breaks", () => {
		expect(draftValues(submission(CRLF)).values.description).toBe(THREE_LINES);
	});

	test("the listing of an accepted submission keeps the 3 lines", () => {
		expect(listingOf(submission(THREE_LINES))?.description).toBe(THREE_LINES);
		expect(listingOf(submission(`${CRLF}\r\n\r\n\r\n`))?.description).toBe(
			THREE_LINES
		);
	});
});

describe("released items (#1257)", () => {
	test("every released item description is already in its stored form", () => {
		for (const item of RELEASED_ITEMS) {
			expect(normalizeItemDescription(item.description), item.name).toBe(
				item.description
			);
		}
	});
});
