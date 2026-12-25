// Every item type has a Workshop decision (#1344): the shop's, the ones that
// are never sold and the ones on their way. A new type without one fails here.
import { describe, expect, test } from "bun:test";

import { KEPT_WEAPON_ITEM_TYPE } from "../../game-contract/src/domains/items-weapons";
import { INVENTORY_ITEM_TYPES } from "./inventory-types";
import { ITEM_TYPES, isPlayerMadeType, SHOP_ITEM_TYPES } from "./item-types";
import { SITE_ITEM_TYPE } from "./site-items";
import {
	isWorkshopItemCategory,
	WORKSHOP_ITEM_CATEGORIES,
} from "./workshop-destinations";
import { workshopItemImage } from "./workshop-item-image";
import {
	openItemTypes,
	UPCOMING_CATEGORIES,
	type UpcomingCategory,
	workshopDecisionOf,
} from "./workshop-item-types";

/** The upcoming types with the one flag turned on. */
const LAUNCHED: UpcomingCategory[] = UPCOMING_CATEGORIES.map((category) => ({
	...category,
	launched: true,
}));

/** A full sentence: a capital first, a full stop last. */
const SENTENCE = /^[A-Z].{8,}\.$/u;

const ALL_TYPES = [
	...new Set([
		...SHOP_ITEM_TYPES,
		...INVENTORY_ITEM_TYPES,
		KEPT_WEAPON_ITEM_TYPE,
	]),
];

describe("the Workshop's decision for each item type", () => {
	test("every type there is has one", () => {
		// Fails for a new type: decide in workshop-item-types.ts.
		expect(
			ALL_TYPES.filter((type) => workshopDecisionOf(type, LAUNCHED) === null)
		).toEqual([]);
	});

	test("each says what players and moderators need to read", () => {
		for (const type of ALL_TYPES) {
			const decision = workshopDecisionOf(type, LAUNCHED);
			const lines: string[] = [];
			if (decision?.how === "closed") {
				lines.push(decision.reason);
			}
			if (decision?.how === "form") {
				lines.push(decision.picture);
				lines.push(decision.file?.help ?? "It has no file.");
				lines.push(decision.staffStep ?? "It is listed right away.");
			}
			for (const line of lines) {
				expect([type, line, SENTENCE.test(line)]).toEqual([type, line, true]);
			}
		}
	});

	test("a type goes to the Item Designer when it has a designer, and only then", () => {
		for (const [type, entry] of Object.entries(ITEM_TYPES)) {
			// Only some looks have a designer; hats and poses still use the form.
			const hasDesigner =
				type !== SITE_ITEM_TYPE &&
				isPlayerMadeType(entry) &&
				entry.designers.length > 0;
			expect([type, workshopDecisionOf(type)?.how === "designer"]).toEqual([
				type,
				hasDesigner,
			]);
		}
	});

	test("a type players make is never closed", () => {
		for (const [type, entry] of Object.entries(ITEM_TYPES)) {
			if (isPlayerMadeType(entry)) {
				expect([type, isWorkshopItemCategory(type)]).toEqual([type, true]);
			}
		}
	});

	test("a type of the form needs its own picture", () => {
		for (const type of openItemTypes(LAUNCHED)) {
			if (workshopDecisionOf(type, LAUNCHED)?.how === "form") {
				expect([type, workshopItemImage(type, "").problem === null]).toEqual([
					type,
					false,
				]);
			}
		}
	});

	test("what is not taken from players", () => {
		// Money, luck, rewards and things built into the game. Think twice
		// before a type is added here: its reason is shown to players.
		expect(
			SHOP_ITEM_TYPES.filter((type) => !isWorkshopItemCategory(type))
				.map(String)
				.sort()
		).toEqual([
			"Backbling",
			"Battle Pass",
			"Chest",
			"Consumable",
			"Description Tag",
			"Entrance Theme",
			"Event Coin",
			"Join Location",
			"Limited Name Tag",
			"Mini Hat",
			"Miscellaneous",
			"Naming Tag",
			"Passive",
			"Pet Egg",
			"Pet Food",
			"Pet Title",
			"Round Music",
			"Round Start Music",
			"Say Sound",
			"Signature Name Tag",
			"Spray Sound",
			"Strange Count Transfer Tool",
			"Strangifier",
			"Title Resizer",
			"Trading Card",
			"Trash",
			"Voice Line Message",
			"Weapon Reinforcement Kit",
			"Weapon Repair Kit",
		]);
	});

	test("an unknown type has no decision and is not open", () => {
		expect(workshopDecisionOf("Hat")).toBeNull();
		expect(workshopDecisionOf("")).toBeNull();
		expect(workshopDecisionOf("toString")).toBeNull();
		expect(isWorkshopItemCategory("Hat")).toBe(false);
	});
});

describe("custom weapons", () => {
	test("are hidden until they launch", () => {
		expect(UPCOMING_CATEGORIES).toContainEqual(
			expect.objectContaining({ launched: false, name: KEPT_WEAPON_ITEM_TYPE })
		);
		expect(WORKSHOP_ITEM_CATEGORIES).not.toContain(KEPT_WEAPON_ITEM_TYPE);
		expect(workshopDecisionOf(KEPT_WEAPON_ITEM_TYPE)).toBeNull();
	});

	test("open with the one flag, and nothing else changes", () => {
		expect(openItemTypes(LAUNCHED)).toEqual([
			...openItemTypes(),
			KEPT_WEAPON_ITEM_TYPE,
		]);
		expect(workshopDecisionOf(KEPT_WEAPON_ITEM_TYPE, LAUNCHED)).toMatchObject({
			file: { required: true },
			how: "form",
		});
	});
});
