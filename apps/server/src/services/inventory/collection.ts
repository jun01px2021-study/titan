// slot_item.php: move an owned item into the collection book (+XP by rarity).
import { isBountyHeadType } from "@hype/contracts/bounty-head-item";
import type { SlotResult } from "@hype/contracts/inventory";
import { isMedalItemType } from "@hype/contracts/medal-items";
import { CollectionSlotModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { MILLI_XP, raiseCareerXp } from "../core/career-xp";
import { recordXpDay } from "../core/xp-day";
import { staysWithOwner } from "../medals/locked";
import { addSeasonXp } from "../progression/seasons/xp";
import { shareThings } from "../social/moment-events-site";

import { toItemDefView } from "./catalog";
import { storeCatalog } from "./catalog-cache";
import { COLLECTION_REWARDS } from "./collection-data";
import { COLLECTION_SECTIONS, sectionMembers } from "./collection-sections";
import { InventoryError } from "./errors";
import { consumeAndRelease, type Id, loadOwned, type Owner } from "./items";
import { isManagedTitle } from "./staff-items/title-guard";

/** The sections this item was the last one of are news for the feed (#1739). */
async function shareFullSections(
	owner: Owner,
	itemId: string,
	session: mongoose.ClientSession
): Promise<void> {
	const members = sectionMembers(await storeCatalog());
	const holding = COLLECTION_SECTIONS.flatMap(({ key, title }, i) => {
		const ids = (members[i] ?? []).map((item) => item.itemId);
		return ids.includes(itemId) ? [{ ids, key, title }] : [];
	});
	if (holding.length === 0) {
		return;
	}
	const slotted = new Set(
		(
			await CollectionSlotModel.distinct("itemId", {
				userId: owner.userId,
			}).session(session)
		).map(String)
	);
	for (const { ids, key, title } of holding) {
		if (ids.every((id) => slotted.has(id))) {
			// biome-ignore lint/performance/noAwaitInLoops: a transaction runs one operation at a time
			await shareThings(
				"collection_done",
				owner.userId,
				[{ id: key, itemId, name: title }],
				{ session }
			);
		}
	}
}

/**
 * slot_item.php: permanently move an item into the collection book (+XP by
 * rarity). A title the site hands out is refused (#1427): its holder can lose
 * it again, so it is no part of a permanent record. So is a medal (#1478):
 * slotting uses the copy up, and a medal never leaves its owner. Nor does a
 * look the player earned (#438). With a
 * `session` it is part of the caller's transaction (an Auto slot, #1772).
 */
export function slotIntoCollection(
	owner: Owner,
	inventoryId: Id,
	{ session: outer }: { session?: mongoose.ClientSession } = {}
): Promise<SlotResult> {
	return withTransaction(
		async (session) => {
			const { item } = await loadOwned(owner, inventoryId, session);
			if (isManagedTitle(item)) {
				throw new InventoryError(
					409,
					"TITLE_NOT_COLLECTABLE",
					"You hold this title for a role, a rank or a result, so it can't go in the collection book."
				);
			}
			if (isMedalItemType(item.type)) {
				throw new InventoryError(
					409,
					"MEDAL_NOT_COLLECTABLE",
					"Medals stay in your medal collection, so they can't go in the collection book."
				);
			}
			if (isBountyHeadType(item.type)) {
				throw new InventoryError(
					409,
					"HEAD_NOT_COLLECTABLE",
					"Bounty heads stay on your trophy shelf, so they can't go in the collection book."
				);
			}
			if (staysWithOwner(item)) {
				throw new InventoryError(
					409,
					"LOOK_NOT_COLLECTABLE",
					"You earned this look, so it stays yours and can't go in the collection book."
				);
			}
			const already = await CollectionSlotModel.exists({
				itemId: item._id,
				userId: owner.userId,
			}).session(session);
			if (already) {
				throw new InventoryError(
					409,
					"ALREADY_COLLECTED",
					"This item is already in your collection book."
				);
			}
			const slotted = await consumeAndRelease(
				owner,
				inventoryId,
				item._id,
				session,
				{ event: "used", via: "collection" }
			);
			await CollectionSlotModel.create(
				[{ itemId: item._id, steamId: owner.steamId, userId: owner.userId }],
				{ session }
			);
			await shareFullSections(owner, String(item._id), session);
			const reward = COLLECTION_REWARDS[item.quality ?? ""] ?? 0;
			let xp = reward;
			if (reward > 0) {
				const career = await raiseCareerXp({
					line: {
						meta: { itemId: String(item._id), serial: slotted.serial ?? null },
						reason: "inventory.collection",
						ref: { id: String(inventoryId), type: "InventoryItem" },
					},
					milliXp: reward * MILLI_XP,
					session,
					userId: owner.userId,
				});
				xp = career?.xp ?? reward;
				await recordXpDay(owner.steamId, xp, "other", session);
				await addSeasonXp({
					now: new Date(),
					session,
					steamId: owner.steamId,
					userId: owner.userId,
					xp: reward,
				});
			}
			return { item: toItemDefView(item), reward: xp };
		},
		{ session: outer }
	);
}
