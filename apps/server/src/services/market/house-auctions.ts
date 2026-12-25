// Titan's own auctions (#244): staff put up a catalogue item with a start, an
// end and a starting bid. Players bid on them like on any auction
// (./auctions.ts) and the same job ends them (./auction-close.ts).
//
// No copy of the item exists until somebody has won: it is made in the
// transaction that ends the auction, so a job that runs twice cannot make a
// second one, and an auction without a bid or a cancelled one leaves nothing
// behind. The winning bid is paid to nobody. The rules are in
// @hype/contracts/house-auction-rules; the start price, the durations and the
// price cap of player auctions do not apply.
import type { StaffAuction, StaffAuctionList } from "@hype/contracts/auctions";
import { STAFF_AUCTIONS_LIMIT } from "@hype/contracts/auctions";
import {
	HOUSE_AUCTION_RULES,
	HOUSE_AUCTION_TIME_TEXT,
	houseAuctionProblems,
	houseAuctionStart,
} from "@hype/contracts/house-auction-rules";
import { MarketAuctionModel, StoreItemModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { givesRandomItem } from "../commerce/random-items";
import { titanWeaponOf } from "../inventory/titan-weapons";
import { assertNoMedals } from "../medals/locked";
import { auctionLabel, callOff } from "./auction-close";
import { type AuctionLean, toViews } from "./auction-views";
import {
	dollars,
	type Id,
	loadUserSummaries,
	MarketError,
	type ObjectId,
	type Session,
	toObjectId,
	unknownUser,
} from "./common";

/** A bid and a cancel at once conflict; the later one reads the new state. */
const TX = { maxRetries: 30 } as const;

/** A head a robot left (services/game/items/heads.ts) is a plain item. */
const HEAD_KEY_PREFIX = "head:";

const HOUSE = { createdById: { $exists: true } };

const notFound = () =>
	new MarketError(404, "NOT_FOUND", "That auction does not exist.");

export interface HouseAuctionInput {
	endsAt: Date;
	itemId: Id;
	/** Lowest first bid in cents. */
	startPrice: number;
	/** Null starts it at once. */
	startsAt: Date | null;
}

/** The checked start; throws what is wrong with the times or the price. */
function checkedStart(input: HouseAuctionInput, now: Date): Date {
	const startsAt = input.startsAt?.getTime() ?? "now";
	const problems = houseAuctionProblems(
		{ endsAt: input.endsAt.getTime(), startPrice: input.startPrice, startsAt },
		now.getTime()
	);
	const time = problems.startsAt ?? problems.endsAt;
	if (time && time !== "price-high" && time !== "price-low") {
		throw new MarketError(400, "INVALID_TIMES", HOUSE_AUCTION_TIME_TEXT[time]);
	}
	if (problems.startPrice === "price-high") {
		throw new MarketError(
			400,
			"PRICE_TOO_HIGH",
			`The starting bid is ${dollars(HOUSE_AUCTION_RULES.maxStartCents)} at most.`
		);
	}
	if (problems.startPrice) {
		throw new MarketError(
			400,
			"PRICE_TOO_LOW",
			`The starting bid is at least ${dollars(HOUSE_AUCTION_RULES.minStartCents)}.`
		);
	}
	return new Date(houseAuctionStart(startsAt, now.getTime()) ?? now.getTime());
}

/**
 * True for an item whose copies are not all alike, so a new one from the
 * catalogue would be an empty shell: a pet, and a weapon kept from MvM.
 */
const needsItsOwnCopy = (def: {
	petKey?: string | null;
	weaponKey?: string | null;
}): boolean =>
	Boolean(def.petKey) ||
	Boolean(
		def.weaponKey &&
			!def.weaponKey.startsWith(HEAD_KEY_PREFIX) &&
			!titanWeaponOf(def.weaponKey)
	);

/**
 * The item must be one that a player can be given when the auction ends: in
 * the catalogue, not retired, and nothing that is only earned or handed out by
 * the site or its staff. Nor may it give a random item: chance costs only
 * Lucky Coins (#1770). Whether players may sell it does not matter.
 */
async function assertGrantable(itemId: ObjectId, session: Session) {
	const def = await StoreItemModel.findById(
		itemId,
		{
			function: 1,
			petKey: 1,
			quality: 1,
			retiredAt: 1,
			titleKey: 1,
			weaponKey: 1,
		},
		{ session }
	).lean();
	if (!def || def.retiredAt) {
		throw new MarketError(404, "ITEM_NOT_FOUND", "Pick an item that exists.");
	}
	await assertNoMedals([itemId], session);
	if (def.quality === "Titanium" || def.titleKey) {
		throw new MarketError(
			409,
			"NOT_TRADABLE",
			"This item is only earned or given out by staff, so it cannot be auctioned."
		);
	}
	if (givesRandomItem(def)) {
		throw new MarketError(
			409,
			"NOT_TRADABLE",
			"This item gives a random item, and nothing like that is sold for credits."
		);
	}
	if (needsItsOwnCopy(def)) {
		throw new MarketError(
			409,
			"NOT_TRADABLE",
			"Every copy of this item is different, so Titan cannot make a new one for an auction."
		);
	}
}

const logTime = (date: Date): string =>
	`${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** Put up an auction of Titan itself. It is in the staff log. */
export function createHouseAuction(
	actor: StaffActor,
	input: HouseAuctionInput,
	now = new Date()
): Promise<AuctionLean> {
	const startedAt = checkedStart(input, now);
	const itemId = toObjectId(input.itemId);
	return withTransaction(async (session) => {
		await assertGrantable(itemId, session);
		const [created] = await MarketAuctionModel.create(
			[
				{
					createdById: toObjectId(actor.id),
					durationMs: input.endsAt.getTime() - startedAt.getTime(),
					endsAt: input.endsAt,
					itemId,
					startedAt,
					startPrice: input.startPrice,
				},
			],
			{ session }
		);
		if (!created) {
			throw new Error("Auction insert failed");
		}
		const auction = created.toObject() as unknown as AuctionLean;
		await logStaffAction(
			actor,
			`put ${await auctionLabel(auction, session)} up for auction from ${dollars(input.startPrice)}, ${logTime(startedAt)} to ${logTime(input.endsAt)}`,
			{ on: { target: `auction:${String(auction._id)}` }, session }
		);
		return auction;
	}, TX);
}

/**
 * Cancel an auction of Titan itself, before its start or while it runs. The
 * highest bid goes back to its bidder in the same transaction, with a notice.
 */
export function cancelHouseAuction(
	actor: StaffActor,
	auctionId: Id,
	now = new Date()
): Promise<AuctionLean> {
	return withTransaction(async (session) => {
		// A player's auction is not found here: only they can cancel it.
		const auction = await MarketAuctionModel.findOne(
			{ ...HOUSE, _id: toObjectId(auctionId) },
			null,
			{ session }
		).lean<AuctionLean>();
		if (!auction) {
			throw notFound();
		}
		if (auction.status === "cancelled") {
			// A repeated cancel: the auction as it is, no second log line.
			return auction;
		}
		if (auction.status !== "active" || auction.endsAt <= now) {
			throw new MarketError(409, "AUCTION_ENDED", "This auction is over.");
		}
		const closed = await callOff(auction, "leader", now, session);
		if (!closed) {
			throw new MarketError(
				409,
				"CONFLICT",
				"This auction just changed. Reload and try again."
			);
		}
		await logStaffAction(
			actor,
			`cancelled the auction of ${await auctionLabel(auction, session)}${auction.leaderId ? `, the bid of ${dollars(auction.currentBid ?? 0)} went back` : ""}`,
			{ on: { target: `auction:${String(auction._id)}` }, session }
		);
		return closed;
	}, TX);
}

/** `rows` for the staff page: with who put them up and who won. */
export async function staffAuctionViews(
	rows: AuctionLean[],
	viewerId: Id
): Promise<StaffAuction[]> {
	const [views, users] = await Promise.all([
		toViews(rows, viewerId, new Map()),
		loadUserSummaries(
			rows
				.flatMap((row) => [row.createdById, row.winnerId])
				.filter((id) => id !== null && id !== undefined)
		),
	]);
	const userOf = (id: ObjectId) => users.get(String(id)) ?? unknownUser(id);
	const byId = new Map(rows.map((row) => [String(row._id), row]));
	return views.flatMap((view) => {
		const row = byId.get(view.id);
		return row?.createdById
			? [
					{
						...view,
						createdBy: userOf(row.createdById),
						winner: row.winnerId ? userOf(row.winnerId) : null,
					},
				]
			: [];
	});
}

/** Titan's own auctions, the newest start first: planned, running and ended. */
export async function listHouseAuctions(
	viewerId: Id,
	now = new Date()
): Promise<StaffAuctionList> {
	const rows = await MarketAuctionModel.find(HOUSE)
		.sort({ startedAt: -1, _id: -1 })
		.limit(STAFF_AUCTIONS_LIMIT)
		.lean<AuctionLean[]>();
	return {
		auctions: await staffAuctionViews(rows, viewerId),
		now: now.toISOString(),
	};
}

/** One row of the staff page, the answer of a change. */
export async function staffAuctionView(
	auction: AuctionLean,
	viewerId: Id
): Promise<StaffAuction> {
	const [view] = await staffAuctionViews([auction], viewerId);
	if (!view) {
		throw notFound();
	}
	return view;
}
