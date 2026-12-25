// The item types the normal form may send in (#1344). Pure: no database.
import { describe, expect, test } from "bun:test";

import {
	openItemTypes,
	UPCOMING_CATEGORIES,
	workshopDecisionOf,
} from "@hype/contracts/workshop-item-types";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import {
	STAFF_ITEM_TYPES,
	staffItemTypes,
} from "../inventory/staff-items/rules";
import { WorkshopError } from "./common";
import { assertItemType } from "./item-type-rules";

const LAUNCHED = UPCOMING_CATEGORIES.map((category) => ({
	...category,
	launched: true,
}));

const FULL = {
	file: "https://files.example/item.zip",
	itemImage: "https://img.example/item.png",
};

/** The error code, or "" when the type is taken. */
function codeOf(
	itemType: string,
	parts: Partial<typeof FULL> = {},
	upcoming = UPCOMING_CATEGORIES
): string {
	try {
		assertItemType({ ...FULL, ...parts, itemType }, upcoming);
		return "";
	} catch (error) {
		return error instanceof WorkshopError ? error.code : "not a WorkshopError";
	}
}

describe("item types sent with the normal form", () => {
	test("every open type is taken with its picture and file", () => {
		for (const type of openItemTypes()) {
			expect([type, codeOf(type)]).toEqual([type, ""]);
		}
	});

	test("a missing picture or file is asked for, when the type needs it", () => {
		for (const type of openItemTypes()) {
			const decision = workshopDecisionOf(type);
			const form = decision?.how === "form" ? decision : null;
			expect([type, codeOf(type, { itemImage: "" })]).toEqual([
				type,
				form ? "ITEM_IMAGE_REQUIRED" : "",
			]);
			expect([type, codeOf(type, { file: "" })]).toEqual([
				type,
				form?.file?.required ? "ITEM_FILE_REQUIRED" : "",
			]);
		}
		expect(codeOf("AFK Sprite", { file: "" })).toBe("ITEM_FILE_REQUIRED");
		// Made in the Item Designer, which has the picture itself.
		expect(codeOf("Badge", { file: "", itemImage: "" })).toBe("");
	});

	test("no type, an unknown one and a closed one are refused", () => {
		expect(codeOf("")).toBe("ITEM_TYPE_REQUIRED");
		expect(codeOf("Hovercraft")).toBe("ITEM_TYPE_UNKNOWN");
		expect(codeOf("Chest")).toBe("ITEM_TYPE_CLOSED");
		expect(codeOf("Medal")).toBe("ITEM_TYPE_CLOSED");
		expect(() => assertItemType({ ...FULL, itemType: "Chest" })).toThrow(
			"A chest is a list of drops with odds."
		);
	});

	test("custom weapons: one flag opens the API and the Item Editor", () => {
		expect(codeOf(KEPT_WEAPON_ITEM_TYPE)).toBe("ITEM_TYPE_UNKNOWN");
		expect(STAFF_ITEM_TYPES).not.toContain(KEPT_WEAPON_ITEM_TYPE);

		expect(codeOf(KEPT_WEAPON_ITEM_TYPE, {}, LAUNCHED)).toBe("");
		expect(codeOf(KEPT_WEAPON_ITEM_TYPE, { file: "" }, LAUNCHED)).toBe(
			"ITEM_FILE_REQUIRED"
		);
		expect(staffItemTypes(openItemTypes(LAUNCHED))).toEqual([
			...STAFF_ITEM_TYPES,
			KEPT_WEAPON_ITEM_TYPE,
		]);
	});

	test("the Item Editor can make every type the Workshop takes", () => {
		for (const type of openItemTypes()) {
			expect(STAFF_ITEM_TYPES).toContain(type);
		}
	});
});
