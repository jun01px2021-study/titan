// Medals as items (#769): a medal stays with the player who earned it. The
// item gateway asks `assertNoMedals` (through `assertMayLeave`,
// market/tradable.ts) before a copy leaves its owner (a trade, a buy order,
// a market listing, a game stake, a giveaway, a Secret Santa parcel), so no
// path, old or new, can move one. The pickers and
// policy checks (market/tradable.ts) refuse them earlier with the same
// message; this is the floor under all of them. Looks a player earned
// (#1506, #438) and bounty heads (#52) are items that stay with their player too, by
// the same check. A pet (#1608) may leave: every page that moves one shows what
// it is (contracts pets/copy-view), and the copy goes with all it is made of.
import {
	BOUNTY_HEAD_FUNCTION,
	BOUNTY_HEAD_ITEM_TYPE,
	BOUNTY_HEAD_LEGACY_ID,
	isBountyHeadType,
} from "@hype/contracts/bounty-head-item";
import { DomainError } from "@hype/contracts/errors";
import { FLAIR, flairTradeable } from "@hype/contracts/flair-catalog";
import {
	isMedalItemType,
	MEDAL_ITEM_TYPE,
	medalIdOfFunction,
} from "@hype/contracts/medal-items";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import { type mongoose, StoreItemModel } from "@hype/db";

import { cached } from "../stats/cache";

type Id = string | mongoose.Types.ObjectId;

export const MEDAL_LOCKED_MESSAGE =
	"Medals stay with the player who earned them: they can't be traded, listed, staked or given.";

/** The error every refused medal move throws (409 MEDAL_LOCKED). */
export const medalLockedError = (): DomainError =>
	new DomainError(409, "MEDAL_LOCKED", MEDAL_LOCKED_MESSAGE);

export const HEAD_LOCKED_MESSAGE =
	"Bounty heads are trophies: they can't be traded, listed, staked or given.";

/**
 * Why a medal or a bounty head never leaves its owner; null for other items.
 * It goes by the type or by the function, which carries the medal's key: the
 * same trophies `lockedItems` finds (#2019).
 */
export function trophyLockedMessage(
	type: string | null | undefined,
	fn?: string | null
): string | null {
	if (isMedalItemType(type) || medalIdOfFunction(fn) !== null) {
		return MEDAL_LOCKED_MESSAGE;
	}
	return isBountyHeadType(type) || fn === BOUNTY_HEAD_FUNCTION
		? HEAD_LOCKED_MESSAGE
		: null;
}

const EARNED_LOOK_MESSAGE =
	"Flair you earned or got in a season cannot be listed, traded, staked or given.";

/** Legacy ids of the looks that are earned and never sold. */
export const EARNED_LOOKS = FLAIR.filter((item) => !flairTradeable(item))
	.map(({ id }) => siteItemLegacyId({ id, source: "flair" }))
	.filter((id) => id !== null);

const EARNED_LOOK_IDS: ReadonlySet<number> = new Set(EARNED_LOOKS);

/** Every store item that stays with its owner, as query conditions. */
const lockedItems = () => [
	{ medalKey: { $type: "string" as const } },
	{ legacyId: { $in: [...EARNED_LOOKS, BOUNTY_HEAD_LEGACY_ID] } },
	{ type: { $in: [MEDAL_ITEM_TYPE, BOUNTY_HEAD_ITEM_TYPE] } },
];

/**
 * True for a store item that never leaves its owner: a medal, a bounty head,
 * or a look the player earned. What offers items to trade or sell leaves these
 * out.
 */
export const staysWithOwner = (item: {
	function?: string | null;
	/** As the catalogue stores it: a number, a numeric string or nothing. */
	legacyId?: unknown;
	type?: string | null;
}): boolean =>
	trophyLockedMessage(item.type, item.function) !== null ||
	Number(item.legacyId) === BOUNTY_HEAD_LEGACY_ID ||
	EARNED_LOOK_IDS.has(Number(item.legacyId));

/**
 * The store item ids of every medal (about 130 at most), earned look and the
 * bounty head, cached a minute: the stake pickers leave them out. A medal
 * made within that minute is still refused by `assertNoMedals` when staked.
 */
export function medalItemIds(): Promise<mongoose.Types.ObjectId[]> {
	return cached("medals:item-ids", 60_000, async () => {
		const rows = await StoreItemModel.find(
			{ $or: lockedItems() },
			{ _id: 1 }
		).lean<{ _id: mongoose.Types.ObjectId }[]>();
		return rows.map((row) => row._id);
	});
}

/**
 * Throw MEDAL_LOCKED when any of the store items `itemIds` is a medal, and
 * NOT_TRADABLE when one is a bounty head or a look earned in a season.
 */
export async function assertNoMedals(
	itemIds: readonly Id[],
	session?: mongoose.ClientSession
): Promise<void> {
	if (itemIds.length === 0) {
		return;
	}
	const hit = await StoreItemModel.findOne(
		{
			$or: lockedItems(),
			_id: { $in: [...itemIds] },
		},
		{ legacyId: 1, medalKey: 1, type: 1 },
		{ session }
	).lean<{
		legacyId?: number | string | null;
		medalKey?: string | null;
		type?: string | null;
	}>();
	if (hit) {
		if (typeof hit.medalKey === "string" || isMedalItemType(hit.type)) {
			throw medalLockedError();
		}
		const head =
			Number(hit.legacyId) === BOUNTY_HEAD_LEGACY_ID
				? HEAD_LOCKED_MESSAGE
				: null;
		throw new DomainError(
			409,
			"NOT_TRADABLE",
			head ?? trophyLockedMessage(hit.type) ?? EARNED_LOOK_MESSAGE
		);
	}
}
