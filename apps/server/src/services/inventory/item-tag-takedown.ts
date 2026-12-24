// Staff take a player's own name or description off an item (#1358): everyone
// sees these texts, so a moderator can remove one from any copy, like a comment.
// Same clear path as the owner's (./item-tags.ts); the staff log row, which keeps
// the removed text, and the notification to the owner are in its transaction.
// The tag is not given back.
import { ITEM_TAGS, type ItemTagKind } from "@hype/contracts/item-tags";
import { InventoryItemModel, UserModel } from "@hype/db";

import { logStaffAction } from "../admin/logs";
import {
	assertCanModerateAuthor,
	authorRole,
	type StaffModerator,
} from "../staff-content/shared";
import { refreshGameTitles } from "../titles/game-tag";
import { notifyUser } from "../workshop/common";
import { InventoryError } from "./errors";
import { clearItemTag } from "./item-tags";
import { ITEM_WRAPPED, isWrapped } from "./wrapped";

const NOUN = {
	description: "description",
	name: "name",
} satisfies Record<ItemTagKind, string>;

/** The copy, when staff may take this text off it; else the refusal. */
async function copyWithText(kind: ItemTagKind, itemId: string) {
	const row = await InventoryItemModel.findById(itemId, {
		customName: 1,
		customText: 1,
		userId: 1,
		wrap: 1,
	}).lean();
	if (!row) {
		throw new InventoryError(
			404,
			"ITEM_NOT_FOUND",
			"This item no longer exists."
		);
	}
	if (isWrapped(row)) {
		throw new InventoryError(
			409,
			ITEM_WRAPPED,
			"This item is wrapped as a present, so nobody sees its text. Remove it after the present is opened."
		);
	}
	if (!row[ITEM_TAGS[kind].field]) {
		throw new InventoryError(
			409,
			"NOT_TAGGED",
			`This item has no custom ${NOUN[kind]}.`
		);
	}
	return row;
}

/**
 * POST /items/:id/custom-name/takedown and custom-description/takedown:
 * moderators, with a reason, on items of players below their own role.
 */
export async function takeDownItemTag(
	staff: StaffModerator,
	kind: ItemTagKind,
	itemId: string,
	reason: string
): Promise<{ message: string }> {
	const { userId } = await copyWithText(kind, itemId);
	const ownerId = String(userId);
	assertCanModerateAuthor(
		staff,
		{ id: ownerId, role: await authorRole(ownerId) },
		"This is your own item. Remove the text in your inventory instead."
	);
	const noun = NOUN[kind];
	const done = await clearItemTag(
		kind,
		{ itemId, userId: ownerId },
		async ({ item, row }, session) => {
			const text = row[ITEM_TAGS[kind].field]?.text ?? "";
			await logStaffAction(
				staff,
				`removed the custom ${noun} "${text}" from item ${itemId} "${item.name}" of user ${ownerId} (reason: ${reason})`,
				{ session }
			);
			await notifyUser(
				ownerId,
				{
					message: `The custom ${noun} on your ${item.name} was removed by a moderator. (Reason: ${reason})`,
					payload: { href: "/inventory", inventoryId: itemId },
					title: `Item ${noun} removed`,
					type: "inventory.item_text_removed",
				},
				session
			);
		}
	);
	if (done.title) {
		const owner = await UserModel.findById(ownerId, { steamId: 1 }).lean<{
			steamId?: string | null;
		}>();
		await refreshGameTitles(owner?.steamId ? [owner.steamId] : []);
	}
	return { message: `The custom ${noun} is gone. The owner was told why.` };
}
