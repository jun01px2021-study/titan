// Which item types the normal form may send in, and with what (#1344). The
// decision for each type is in @hype/contracts/workshop-item-types; the types
// of the Item Designer have their own rules in ./designer.
import { itemTypeName } from "@hype/contracts/item-type-names";
import {
	UPCOMING_CATEGORIES,
	type UpcomingCategory,
	workshopDecisionOf,
} from "@hype/contracts/workshop-item-types";

import { WorkshopError } from "./common";

export interface ItemTypeSource {
	file: string;
	itemImage: string;
	itemType: string;
}

const refused = (code: string, message: string) =>
	new WorkshopError(422, code, message);

/**
 * Throws 422 when an item cannot be sent in as this type: no type or one that
 * does not exist, a type that is not taken from players, or one that came
 * without its picture or its file.
 */
export function assertItemType(
	{ file, itemImage, itemType }: ItemTypeSource,
	upcoming: readonly UpcomingCategory[] = UPCOMING_CATEGORIES
): void {
	if (!itemType) {
		throw refused("ITEM_TYPE_REQUIRED", "Pick the item type");
	}
	const name = itemTypeName(itemType);
	const decision = workshopDecisionOf(itemType, upcoming);
	if (!decision) {
		throw refused(
			"ITEM_TYPE_UNKNOWN",
			`"${name}" is not an item type of the Workshop`
		);
	}
	if (decision.how === "closed") {
		throw refused(
			"ITEM_TYPE_CLOSED",
			`${name} is not open for submissions. ${decision.reason}`
		);
	}
	if (decision.how === "designer") {
		return;
	}
	if (!itemImage) {
		throw refused(
			"ITEM_IMAGE_REQUIRED",
			`Add the item's picture. ${decision.picture}`
		);
	}
	if (decision.file?.required && !file) {
		throw refused(
			"ITEM_FILE_REQUIRED",
			`Add the item's file URL. ${decision.file.help}`
		);
	}
}
