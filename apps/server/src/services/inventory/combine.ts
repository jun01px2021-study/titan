// Combining duplicates (#265): plain copies of the same item are used up and
// give one copy XP. It is the level the copy also climbs while it is equipped
// (@hype/contracts/item-xp), so there is one level per copy and one top, 100.
// What a duplicate gives is in @hype/contracts/item-upgrades.

import { typeHasLevel } from "@hype/contracts/item-level";
import type {
	CombineResult,
	CombineView,
	Duplicate,
} from "@hype/contracts/item-upgrade-schema";
import { combineXp } from "@hype/contracts/item-upgrades";
import { addItemXp, ITEM_MAX_LEVEL } from "@hype/contracts/item-xp";
import { InventoryItemModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { latestHold } from "../market/item-hold";
import { tradedCopies } from "./auto-slot-rules";
import { endCopies } from "./item-gateway";
import { levelCopy } from "./item-gateway-upgrade";
import { type Id, loadOwned, type Owner, type StoreItemDoc } from "./items";
import { keptLevel } from "./levels";
import {
	copyBlock,
	notUpgradeable,
	upgradeBlocked,
	upgradeChanged,
} from "./upgrade-copy";
import { isUpgradeable, PLAIN_COPY } from "./upgrade-rules";
import { wornCopyIds } from "./worn-now";

/** Duplicates the window lists: at most COMBINE_MAX go in at once. */
const SHOWN_MAX = 200;

interface LevelRow {
	_id: mongoose.Types.ObjectId;
	heldUntil?: Date | null;
	level?: number | null;
	levelXp?: number | null;
	serial?: number | null;
}

type Owned = Awaited<ReturnType<typeof loadOwned>>;

/** A copy that never got a level is at the first one. */
const progressOf = ({ level, levelXp }: LevelRow) => ({
	level: keptLevel(level) ?? 1,
	xp: levelXp ?? 0,
});

const canCombine = (item: StoreItemDoc): boolean =>
	typeHasLevel(item.type) && isUpgradeable(item);

const TOP = `This copy is at level ${ITEM_MAX_LEVEL}, the highest one.`;

/** Why nothing can go into this copy now, or null. Worn is fine: it stays. */
const closedFor = async (
	row: Owned["row"],
	session?: mongoose.ClientSession
): Promise<string | null> =>
	progressOf(row as LevelRow).level >= ITEM_MAX_LEVEL
		? TOP
		: await copyBlock(row, "combined", { session, worn: true });

/** The owner's other copies that can go in: all of them, or the picked ones. */
async function duplicatesOf(
	{ _id, itemId, userId }: Owned["row"],
	picked?: { ids: readonly string[]; session: mongoose.ClientSession }
): Promise<LevelRow[]> {
	const session = picked?.session ?? null;
	const rows = await InventoryItemModel.find(
		{
			_id: { $ne: _id, ...(picked ? { $in: picked.ids } : {}) },
			favourite: { $ne: true },
			itemId,
			userId,
			...PLAIN_COPY,
		} as Record<string, unknown>,
		{ heldUntil: 1, level: 1, levelXp: 1, serial: 1 }
	)
		.sort({ level: 1, _id: 1 })
		.limit(SHOWN_MAX)
		.session(session)
		.lean<LevelRow[]>();
	const worn = await wornCopyIds(userId, [itemId], session);
	const traded = await tradedCopies(userId, session);
	return rows.filter(
		(row) => !(worn.has(String(row._id)) || traded.has(String(row._id)))
	);
}

/** The Combine part of an item's window; null for an item it is not for. */
export async function combineView({
	item,
	row,
}: Owned): Promise<CombineView | null> {
	if (!canCombine(item)) {
		return null;
	}
	const duplicates = (await duplicatesOf(row)).map((copy): Duplicate => {
		const progress = progressOf(copy);
		return {
			...progress,
			gives: combineXp(item.quality ?? "Common", progress),
			id: String(copy._id),
			serial: copy.serial ?? null,
		};
	});
	return {
		...progressOf(row as LevelRow),
		closed: await closedFor(row),
		duplicates,
	};
}

/** Use up the picked duplicates (`copies`) and give their XP to one copy. */
export function combineItems(
	owner: Owner,
	inventoryId: Id,
	copies: readonly string[]
): Promise<CombineResult> {
	return withTransaction(async (session) => {
		const { item, row } = await loadOwned(owner, inventoryId, session);
		if (!canCombine(item)) {
			throw notUpgradeable("Copies of this item cannot be combined.");
		}
		const closed = await closedFor(row, session);
		if (closed) {
			throw upgradeBlocked(closed);
		}
		const used = await duplicatesOf(row, { ids: copies, session });
		const ended =
			used.length === copies.length
				? await endCopies(
						owner.userId,
						used.map(({ _id }) => _id),
						{
							event: "used",
							ref: { id: row._id, type: "InventoryItem" },
							via: "combine",
						},
						session,
						{ favourite: { $ne: true }, ...PLAIN_COPY }
					)
				: [];
		if (ended.length !== copies.length) {
			throw upgradeChanged(
				"Some of these copies can no longer be used. Nothing was combined; check your picks and try again."
			);
		}
		const kept = row as LevelRow;
		const gained = used.reduce(
			(sum, copy) =>
				sum + combineXp(item.quality ?? "Common", progressOf(copy)),
			0
		);
		const { level, xp } = addItemXp(progressOf(kept), gained);
		const changed = await levelCopy(
			kept,
			owner.userId,
			{ heldUntil: latestHold(used), level, levelXp: xp },
			session
		);
		if (!changed) {
			throw upgradeChanged(
				"This copy changed meanwhile. Nothing was combined; try again."
			);
		}
		return {
			level,
			message:
				level > progressOf(kept).level
					? `Your copy is level ${level} now.`
					: `Your copy got ${gained.toLocaleString("en-US")} XP.`,
			used: ended.length,
			xp,
		};
	});
}
