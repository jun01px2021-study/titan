// The preview of an Auto slot (#1772): the one copy per missing item the
// player's choices would slot, with its real level and marks (#1621) and the
// XP it pays. Reads only; the job is services/bulk-jobs/collection.ts.
import type {
	AutoSlotChoices,
	AutoSlotCopy,
	AutoSlotLeft,
	AutoSlotPreview,
	AutoSlotSection,
} from "@hype/contracts/collection-auto-slot";
import { AUTO_SLOT_LEFT } from "@hype/contracts/collection-auto-slot";
import type { ItemQuality } from "@hype/contracts/items";
import { CollectionSlotModel, ProfileModel } from "@hype/db";

import { careerXpOf, MILLI_XP } from "../core/career-xp";
import {
	copiesByItem,
	pickCopy,
	type RuleCopy,
	usesOf,
} from "./auto-slot-rules";
import { toItemDefView } from "./catalog";
import { type CatalogItem, storeCatalog } from "./catalog-cache";
import { COLLECTION_REWARDS } from "./collection-data";
import { slottingPaid } from "./collection-paid";
import { COLLECTION_SECTIONS, sectionMembers } from "./collection-sections";
import { inventoryCopies, withCopy } from "./item-copies";
import type { Id, Owner } from "./items";
import { ownedCounts } from "./owned-counts";

/**
 * What the chosen sections miss: the sections, and each item with its own. A
 * section that needs no slotting is never one of them (#1821).
 */
function missingOf(
	catalog: Map<string, CatalogItem>,
	slotted: ReadonlyMap<string, number>,
	{ qualities, sections }: AutoSlotChoices
) {
	const heads: AutoSlotSection[] = [];
	const items = new Map<string, string[]>();
	const members = sectionMembers(catalog);
	for (const [i, { key, optional, title }] of COLLECTION_SECTIONS.entries()) {
		if (optional || (sections && !sections.includes(key))) {
			continue;
		}
		const missing = (members[i] ?? []).filter(
			({ itemId }) => !slotted.has(itemId)
		);
		if (missing.length === 0) {
			continue;
		}
		heads.push({ key, missing: missing.length, title });
		for (const { itemId, quality } of missing) {
			if (!qualities || qualities.includes(quality as ItemQuality)) {
				items.set(itemId, [...(items.get(itemId) ?? []), key]);
			}
		}
	}
	return { heads, items };
}

/** The XP a slotted item pays this player, as `slotIntoCollection` gives it. */
async function xpOf(userId: Id): Promise<(quality: string) => number> {
	const profile = await ProfileModel.findOne(
		{ userId },
		{ "rebirth.count": 1 }
	).lean();
	const rebirths = profile?.rebirth?.count ?? 0;
	return (quality) =>
		careerXpOf((COLLECTION_REWARDS[quality] ?? 0) * MILLI_XP, rebirths).xp;
}

export async function autoSlotPreview(
	{ userId }: Owner,
	choices: AutoSlotChoices
): Promise<AutoSlotPreview> {
	const [catalog, slotted, xp] = await Promise.all([
		storeCatalog(),
		ownedCounts(CollectionSlotModel, userId),
		xpOf(userId),
	]);
	const { heads, items } = missingOf(catalog, slotted, choices);
	const byItem = await copiesByItem(userId, [...items.keys()]);
	const uses = await usesOf(userId, byItem);
	const picked: { copy: RuleCopy; itemId: string; owned: number }[] = [];
	const left = new Map<AutoSlotLeft, number>();
	// In the book's order: by section, then by rarity and name.
	for (const itemId of items.keys()) {
		const copies = byItem.get(itemId);
		if (copies) {
			const pick = pickCopy(copies, uses, choices);
			if ("copy" in pick) {
				picked.push({ ...pick, itemId });
			} else {
				left.set(pick.reason, (left.get(pick.reason) ?? 0) + 1);
			}
		}
	}
	const [views, paid] = await Promise.all([
		inventoryCopies(
			picked.map(({ copy }) => copy._id),
			userId
		),
		slottingPaid(
			userId,
			picked.map(({ copy }) => copy)
		),
	]);
	return {
		copies: picked.flatMap(({ copy, itemId, owned }): AutoSlotCopy[] => {
			const item = catalog.get(itemId);
			const id = String(copy._id);
			return item
				? [
						{
							id,
							item: withCopy(toItemDefView(item), views.get(id)),
							owned,
							sections: items.get(itemId) ?? [],
							xp: paid(copy) ? 0 : xp(item.quality),
						},
					]
				: [];
		}),
		left: AUTO_SLOT_LEFT.flatMap((reason) => {
			const count = left.get(reason) ?? 0;
			return count > 0 ? [{ count, reason }] : [];
		}),
		sections: heads,
	};
}
