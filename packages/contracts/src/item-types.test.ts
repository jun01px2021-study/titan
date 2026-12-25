// One list of item types (#1630): every shop category is either made by
// players, with a designer or on the short list of those still to come, or
// marked as staff's. A new type that is in neither group fails here (and does
// not compile), and so does a designer nobody can reach.
import { describe, expect, test } from "bun:test";

import { idOfPiece } from "./flair-piece";
import { PIECE_START } from "./flair-piece-options";
import { itemEffectOf } from "./item-effects";
import {
	designerKindsInGroup,
	ITEM_TYPE_GROUPS,
	ITEM_TYPES,
	ITEM_TYPES_WITHOUT_DESIGNER,
	isPlayerMadeType,
	SHOP_ITEM_TYPES,
} from "./item-types";
import { siteItemOfFunction } from "./site-items";
import { itemKindOf } from "./staff-item-kinds";
import {
	DESIGNER_KINDS,
	designerKind,
	designFunction,
} from "./workshop-designer";
import { isWorkshopItemCategory } from "./workshop-destinations";
import { workshopItemImage } from "./workshop-item-image";

describe("the list of item types", () => {
	test("everything the shop sells is in it, once, and nothing else is", () => {
		expect(Object.keys(ITEM_TYPES).sort()).toEqual([...SHOP_ITEM_TYPES].sort());
	});

	test("a type players make has a group and its own designers; staff's a reason", () => {
		for (const [type, entry] of Object.entries(ITEM_TYPES)) {
			if (!isPlayerMadeType(entry)) {
				expect([type, entry.staffOnly.length > 10]).toEqual([type, true]);
				continue;
			}
			expect(ITEM_TYPE_GROUPS.map((group) => group.id)).toContain(entry.group);
			for (const designer of entry.designers) {
				expect(designerKind(designer).itemType).toBe(type);
			}
		}
	});

	test("the types whose designer is still to come", () => {
		// Take a type off this list with its designer. Never add one to it to
		// get past this test: a new type ships with its designer.
		expect([...ITEM_TYPES_WITHOUT_DESIGNER].sort()).toEqual(["Profile Theme"]);
	});

	test("every designer is in one group of the picker", () => {
		const grouped = ITEM_TYPE_GROUPS.flatMap((group) =>
			designerKindsInGroup(group.id)
		);
		expect(grouped.map((kind) => kind.id).sort()).toEqual(
			DESIGNER_KINDS.map((kind) => kind.id).sort()
		);
	});

	test("an accepted design can be sold: shop category, staff kind, picture", () => {
		for (const kind of DESIGNER_KINDS) {
			const { itemType, label, picture, piece, slot } = kind;
			// A look of the website is all in its function, a sprite in its name.
			const sprite = picture
				? designFunction(kind, { soundName: "ws_test_44ee55" })
				: "";
			const fn = piece
				? designFunction(kind, { look: idOfPiece(PIECE_START[piece], true) })
				: sprite;
			const itemImage = picture ? "https://media.test/uploads/a.webp" : "";
			expect([label, isWorkshopItemCategory(itemType)]).toEqual([label, true]);
			expect([
				label,
				workshopItemImage(itemType, itemImage, fn).problem,
			]).toEqual([label, null]);
			// Text items are read by their own format, the rest by a staff kind. A
			// Badge is its picture: it has no function to read.
			expect([
				label,
				itemEffectOf(itemType) !== null ||
					itemKindOf(itemType, fn) !== "other" ||
					siteItemOfFunction(fn) !== null ||
					picture?.reads === "nothing",
			]).toEqual([label, true]);
			// A Paint Can is used up, never worn, and a look is worn on the
			// website: neither has a loadout slot of the game.
			expect([label, slot === null]).toEqual([
				label,
				itemType === "Paint Can" || piece !== undefined,
			]);
		}
	});
});
