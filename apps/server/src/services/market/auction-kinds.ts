// Which auctions players see and bid on: the ones players put up (#535) and
// Titan's own (#244) have a flag each. An auction whose flag is off is not
// listed and answers like one that does not exist; it still ends on time
// (./auction-close.ts reads no flag).
import { MarketAuctionModel } from "@hype/db";

import { isFlagEnabled } from "../core/flags";
import { type Id, MarketError, type ObjectId, toObjectId } from "./common";

export interface AuctionKinds {
	/** Titan's own, flag `houseAuctions`. */
	house: boolean;
	/** The ones players put up, flag `auctions`. */
	player: boolean;
}

export const ALL_AUCTION_KINDS: AuctionKinds = { house: true, player: true };

/** The kinds whose flag is on now. */
export async function openAuctionKinds(): Promise<AuctionKinds> {
	const [house, player] = await Promise.all([
		isFlagEnabled("houseAuctions"),
		isFlagEnabled("auctions"),
	]);
	return { house, player };
}

interface AuctionKindFilter {
	_id?: { $in: ObjectId[] };
	createdById?: { $exists: boolean };
}

/** The part of a query that leaves only the auctions of `kinds`. */
export function auctionKindFilter({
	house,
	player,
}: AuctionKinds): AuctionKindFilter {
	if (house && player) {
		return {};
	}
	if (house || player) {
		return { createdById: { $exists: house } };
	}
	return { _id: { $in: [] } };
}

/** Throws a 404 for an auction whose kind is switched off. */
export async function assertAuctionOpen(auctionId: Id): Promise<void> {
	const kinds = await openAuctionKinds();
	if (kinds.house && kinds.player) {
		return;
	}
	const open = await MarketAuctionModel.exists({
		$and: [{ _id: toObjectId(auctionId) }, auctionKindFilter(kinds)],
	});
	if (!open) {
		throw new MarketError(404, "NOT_FOUND", "That auction does not exist.");
	}
}
