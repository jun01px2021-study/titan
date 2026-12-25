/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { StaffStepNote } from "./staff-step-note";

const html = (itemType: string, result = "pending", canMakeItem = false) =>
	renderToStaticMarkup(
		<StaffStepNote
			canMakeItem={canMakeItem}
			itemType={itemType}
			result={result}
			submissionId="656565656565656565656565"
		/>
	);

describe("StaffStepNote", () => {
	test("says what staff do before a type with game files is sold", () => {
		expect(html("AFK Sprite")).toContain(
			"Its sprite goes into the game files first."
		);
		expect(html("Chest")).toContain("This type is not taken from players.");
	});

	test("only the owner role gets the link to the Item Editor", () => {
		expect(html("AFK Sprite")).not.toContain("/admin/items/new");
		expect(html("AFK Sprite", "pending", true)).toContain(
			"/admin/items/new?submission=656565656565656565656565"
		);
	});

	test("nothing for a type an accept lists by itself, or after the review", () => {
		expect(html("Badge")).toBe("");
		expect(html("Name Tag")).toBe("");
		expect(html("Trail")).toBe("");
		expect(html("AFK Sprite", "accepted")).toBe("");
	});
});
