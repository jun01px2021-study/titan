// Which copies of a target a set may take. Plain copies are rows of the base
// definition that are not favourited, minus one copy kept for an equipped
// slot. Favourites and that kept copy are "protected": taken only when the
// player picked them (`includeProtected`). An Unusual (#1449) or Shiny copy
// (#313) is a stack of its own and never one of these (#1724), and rarity variants are other
// definitions: neither is counted or taken.
import { InventoryItemModel, LoadoutSlotModel } from "@hype/db";

import type { ClientSession, Id, Owner } from "../inventory/items";
import { oid } from "../inventory/queries";
import { sameStack } from "../inventory/unusual-stacks";
import { NOT_WRAPPED } from "../inventory/wrapped";

/**
 * One row is one copy; stacked rows (quantity above 1) are not copies. A
 * wrapped present (#1351), an Unusual (#1724) or Shiny copy (#313) and a pet
 * (#1608) are never poured in: not counted, never picked.
 */
const SINGLE_COPY = {
	pet: null,
	quantity: { $in: [1, null] },
	...sameStack(null),
	...NOT_WRAPPED,
};

/** "Add all" never takes a favourite. */
const NOT_FAVOURITE = { favourite: { $ne: true } };

export interface CopyCounts {
	/** Plain copies ("Add all" takes these). */
	eligible: number;
	/** Favourites and the copy kept for an equipped slot. */
	protectedCopies: number;
}

async function ownedState(owner: Owner, itemId: Id, session?: ClientSession) {
	const base = { itemId, userId: owner.userId, ...SINGLE_COPY };
	// Sequential: operations on one transaction session must not overlap.
	const total = await InventoryItemModel.countDocuments(base, { session });
	const plain = await InventoryItemModel.countDocuments(
		{ ...base, ...NOT_FAVOURITE },
		{ session }
	);
	const equipped = await LoadoutSlotModel.exists({
		itemId,
		userId: owner.userId,
	}).session(session ?? null);
	const kept = equipped && plain > 0 ? 1 : 0;
	return { kept, plain, total };
}

/** How many copies of `itemId` the owner can pour in, plain and protected. */
export async function countCopies(
	owner: Owner,
	itemId: Id,
	session?: ClientSession
): Promise<CopyCounts> {
	const { kept, plain, total } = await ownedState(owner, itemId, session);
	return { eligible: plain - kept, protectedCopies: total - (plain - kept) };
}

/**
 * `countCopies` for many items at once, plain copies only, by item id (an
 * item the owner has none of is not in the map). Two reads whatever the
 * number of items: the shop picker asks for a whole page (#937).
 */
export async function countEligible(
	owner: Owner,
	itemIds: readonly Id[]
): Promise<Map<string, number>> {
	const [rows, equipped] = await Promise.all([
		InventoryItemModel.aggregate<{ _id: unknown; plain: number }>([
			// An aggregate is not cast: match the stored ObjectIds.
			{
				$match: {
					itemId: { $in: itemIds.map(oid) },
					userId: oid(owner.userId),
					...SINGLE_COPY,
					...NOT_FAVOURITE,
				},
			},
			{ $group: { _id: "$itemId", plain: { $sum: 1 } } },
		]),
		LoadoutSlotModel.distinct("itemId", {
			itemId: { $in: [...itemIds] },
			userId: owner.userId,
		}),
	]);
	const kept = new Set(equipped.map(String));
	return new Map(
		rows.map(({ _id, plain }) => {
			const id = String(_id);
			return [id, kept.has(id) ? plain - 1 : plain];
		})
	);
}

/**
 * Up to `count` row ids to pour in: oldest plain copies first, then (only
 * with `includeProtected`) the kept equipped copy and favourites.
 */
export async function pickCopies(
	owner: Owner,
	itemId: Id,
	count: number,
	includeProtected: boolean,
	session: ClientSession
): Promise<Id[]> {
	const base = { itemId, userId: owner.userId, ...SINGLE_COPY };
	if (includeProtected) {
		const rows = await InventoryItemModel.find(base, { _id: 1 }, { session })
			.sort({ favourite: 1, _id: 1 })
			.limit(count)
			.lean();
		return rows.map((r) => r._id);
	}
	const { kept, plain } = await ownedState(owner, itemId, session);
	const take = Math.min(count, plain - kept);
	if (take <= 0) {
		return [];
	}
	const rows = await InventoryItemModel.find(
		{ ...base, ...NOT_FAVOURITE },
		{ _id: 1 },
		{ session }
	)
		.sort({ _id: 1 })
		.limit(take)
		.lean();
	return rows.map((r) => r._id);
}
