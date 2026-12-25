// Auctions of Titan itself (#244): no bid before the start, a start from one
// cent without a price cap, the credits go to nobody, and the item is made
// once, for the winner, and for nobody when there is none.
// Requires the local replica set: bun test apps/server/src/services/market
import { afterEach, describe, expect, test } from "bun:test";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "@hype/contracts/auction-rules";
import {
	InventoryItemModel,
	LedgerEntryModel,
	MarketAuctionModel,
	MarketSaleModel,
	NotificationModel,
	ServerLogModel,
	StoreItemModel,
} from "@hype/db";

import { closeAuction, closeDueAuctions } from "./auction-close";
import {
	auctionOf,
	creditsWithBids,
	endAt,
	ledgerSum,
	noticesOf,
} from "./auction-test-helpers";
import { auctionDetail, listAuctions } from "./auction-views";
import { cancelAuction, placeBid } from "./auctions";
import type { Actor } from "./common";
import {
	copiesOf,
	creditsEverywhere,
	creditsOf,
	fulfilled,
	makeItem,
	makeUser,
	setupMarketDb,
} from "./exchange-test-helpers";
import {
	cancelHouseAuction,
	createHouseAuction,
	type HouseAuctionInput,
	listHouseAuctions,
} from "./house-auctions";
import { type ArmedFailpoint, failOnCall } from "./testing/failpoint";

setupMarketDb();

let armed: ArmedFailpoint | null = null;
afterEach(() => {
	armed?.restore();
	armed = null;
});

const inFuture = (ms: number) => new Date(Date.now() + ms);
const staffOf = ({ name, steamId, userId }: Actor) => ({
	id: userId,
	name,
	steamId,
});

/** Titan auctions a $10.00 hat from one cent, a day long, already running. */
async function houseAuction(input: Partial<HouseAuctionInput> = {}) {
	const admin = await makeUser("admin", 1000);
	const item = await makeItem(1000);
	const auction = await createHouseAuction(staffOf(admin), {
		endsAt: inFuture(DAY_MS),
		itemId: item._id,
		startPrice: 1,
		startsAt: null,
		...input,
	});
	return { admin, id: auction._id, item };
}

/** One that ann leads with $4.50 and whose time is up at `end`. */
async function dueAuction() {
	const made = await houseAuction();
	const ann = await makeUser("ann", 1000);
	await placeBid(ann, made.id, 450);
	const end = new Date();
	await endAt(made.id, end);
	return { ...made, ann, end };
}

describe("the start", () => {
	test("is respected: no bid before it, bids after it", async () => {
		const { id } = await houseAuction({
			endsAt: inFuture(2 * DAY_MS),
			startsAt: inFuture(DAY_MS),
		});
		const ann = await makeUser("ann", 1000);
		await expect(placeBid(ann, id, 100)).rejects.toMatchObject({
			code: "NOT_STARTED",
			status: 409,
		});
		expect(await creditsOf(ann)).toBe(1000);
		expect((await auctionOf(id)).bidCount).toBe(0);
		expect(await LedgerEntryModel.countDocuments()).toBe(0);

		await MarketAuctionModel.updateOne(
			{ _id: id },
			{ $set: { startedAt: new Date(Date.now() - 1000) } }
		);
		await placeBid(ann, id, 100);
		expect(await creditsOf(ann)).toBe(900);
		expect((await auctionOf(id)).currentBid).toBe(100);
	});

	test("a planned auction is listed with its start, not as running", async () => {
		const startsAt = inFuture(DAY_MS);
		const { id } = await houseAuction({
			endsAt: inFuture(2 * DAY_MS),
			startsAt,
		});
		const list = await listAuctions(null);
		expect(list.running).toBe(0);
		expect(list.auctions).toHaveLength(1);
		expect(list.auctions[0]).toMatchObject({
			cap: null,
			id: String(id),
			seller: null,
			startedAt: startsAt.toISOString(),
			status: "active",
		});
	});

	test("no start means now", async () => {
		const { id } = await houseAuction();
		expect((await auctionOf(id)).startedAt.getTime()).toBeLessThanOrEqual(
			Date.now()
		);
		expect((await listAuctions(null)).running).toBe(1);
	});
});

describe("putting one up", () => {
	test("starts at one cent, has no price cap and is in the staff log", async () => {
		const { admin, id } = await houseAuction();
		expect(await auctionOf(id)).toMatchObject({
			bidCount: 0,
			startPrice: 1,
			status: "active",
		});
		const ann = await makeUser("ann", 100_000);
		await placeBid(ann, id, 1);
		expect((await auctionOf(id)).currentBid).toBe(1);
		// A player's auction of this item stops at $20.00.
		const bob = await makeUser("bob", 100_000);
		await placeBid(bob, id, 50_000);
		expect(await auctionOf(id)).toMatchObject({
			currentBid: 50_000,
			status: "active",
		});
		expect(
			await ServerLogModel.countDocuments({
				actorId: admin.userId,
				target: `auction:${String(id)}`,
			})
		).toBe(1);
	});

	test("makes no copy of the item and moves no credits", async () => {
		const { admin, item } = await houseAuction();
		expect(await InventoryItemModel.countDocuments({ itemId: item._id })).toBe(
			0
		);
		expect(await creditsOf(admin)).toBe(1000);
	});

	test("refuses times and prices outside the rules", async () => {
		const cases = [
			[{ startPrice: 0 }, "PRICE_TOO_LOW"],
			[{ startPrice: 10_000_001 }, "PRICE_TOO_HIGH"],
			[{ endsAt: inFuture(MINUTE_MS) }, "INVALID_TIMES"],
			[{ endsAt: inFuture(31 * DAY_MS) }, "INVALID_TIMES"],
			[{ startsAt: inFuture(-HOUR_MS) }, "INVALID_TIMES"],
			[{ startsAt: inFuture(2 * DAY_MS) }, "INVALID_TIMES"],
		] as const;
		for (const [change, code] of cases) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expect(houseAuction(change)).rejects.toMatchObject({ code });
		}
		expect(await MarketAuctionModel.countDocuments()).toBe(0);
		expect(await ServerLogModel.countDocuments()).toBe(0);
	});

	test("refuses an item a player cannot be given", async () => {
		const retired = await makeItem(1000, { retiredAt: new Date() });
		const titanium = await makeItem(1000, { quality: "Titanium" });
		const medal = await makeItem(0, { medalKey: "first-win" });
		const title = await makeItem(0, { titleKey: "role.mod" });
		const pet = await makeItem(0, { petKey: "1:Rare" });
		const gone = await makeItem(1000);
		// Nothing on sale gives a random item (#1770).
		const chest = await makeItem(1000, { function: "Chest_Rare" });
		await StoreItemModel.deleteOne({ _id: gone._id });
		const cases = [
			[retired._id, "ITEM_NOT_FOUND"],
			[titanium._id, "NOT_TRADABLE"],
			[medal._id, "MEDAL_LOCKED"],
			[title._id, "NOT_TRADABLE"],
			[pet._id, "NOT_TRADABLE"],
			[chest._id, "NOT_TRADABLE"],
			[gone._id, "ITEM_NOT_FOUND"],
		] as const;
		for (const [itemId, code] of cases) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expect(houseAuction({ itemId })).rejects.toMatchObject({ code });
		}
		expect(await MarketAuctionModel.countDocuments()).toBe(0);
	});

	test("whoever put it up does not bid on it", async () => {
		const { admin, id } = await houseAuction();
		await expect(placeBid(admin, id, 100)).rejects.toMatchObject({
			code: "OWN_AUCTION",
		});
		expect(await creditsOf(admin)).toBe(1000);
	});
});

describe("the end", () => {
	test("the winner gets the item and the credits leave circulation", async () => {
		const { admin, ann, end, id, item } = await dueAuction();
		const total = await creditsWithBids();
		expect(await closeDueAuctions(end)).toEqual({
			cancelled: 0,
			failed: [],
			sold: 1,
			unsold: 0,
		});
		expect(await copiesOf(ann, item._id)).toBe(1);
		expect(
			await InventoryItemModel.findOne({ userId: ann.userId }).lean()
		).toMatchObject({ paidPrice: 450 });
		expect(await creditsOf(ann)).toBe(550);
		expect(await creditsOf(admin)).toBe(1000);
		expect(await creditsEverywhere()).toBe(total - 450);
		expect(await ledgerSum(ann, "market.house-auction.bid")).toEqual({
			count: 1,
			sum: -450,
		});
		expect(await LedgerEntryModel.countDocuments()).toBe(1);
		// Not a sale between players: no price history, no payout.
		expect(await MarketSaleModel.countDocuments()).toBe(0);
		expect(await auctionOf(id)).toMatchObject({ status: "sold" });
		expect(await noticesOf(ann, "market.auction.won")).toBe(1);
		expect(await noticesOf(admin, "market.auction.sold")).toBe(0);
	});

	test("an outbid player has the credits back and pays nothing", async () => {
		const { id, item } = await houseAuction();
		const ann = await makeUser("ann", 1000);
		const bob = await makeUser("bob", 1000);
		await placeBid(ann, id, 1);
		await placeBid(bob, id, 500);
		expect(await creditsOf(ann)).toBe(1000);
		expect(await ledgerSum(ann, "market.house-auction.outbid")).toEqual({
			count: 1,
			sum: 1,
		});
		const end = new Date();
		await endAt(id, end);
		await closeDueAuctions(end);
		expect(await copiesOf(ann, item._id)).toBe(0);
		expect(await copiesOf(bob, item._id)).toBe(1);
		expect(await creditsOf(bob)).toBe(500);
	});

	test("closed many times at once and again later: one item", async () => {
		const { ann, end, id, item } = await dueAuction();
		const results = await Promise.allSettled(
			Array.from({ length: 6 }, () => closeAuction(id, end))
		);
		expect(fulfilled(results).filter(Boolean)).toHaveLength(1);
		expect(await closeAuction(id, new Date())).toBeNull();
		expect((await closeDueAuctions(new Date())).sold).toBe(0);
		expect(await copiesOf(ann, item._id)).toBe(1);
		expect(await InventoryItemModel.countDocuments()).toBe(1);
		expect(await creditsOf(ann)).toBe(550);
	});

	test("a close that stops half way grants nothing, and the next one grants once", async () => {
		const { ann, end, id, item } = await dueAuction();
		// The notification is the last write: the item is made by then.
		armed = failOnCall(NotificationModel, "insertMany");
		const failed = await closeDueAuctions(end);
		expect(failed.failed.map((f) => f.id)).toEqual([String(id)]);
		expect((await auctionOf(id)).status).toBe("active");
		expect(await copiesOf(ann, item._id)).toBe(0);
		armed.restore();
		expect((await closeDueAuctions(end)).sold).toBe(1);
		expect(await copiesOf(ann, item._id)).toBe(1);
		expect(await creditsOf(ann)).toBe(550);
	});

	test("without a bid nothing is granted and nothing is left over", async () => {
		const { id } = await houseAuction();
		const end = new Date();
		await endAt(id, end);
		expect(await closeDueAuctions(end)).toEqual({
			cancelled: 0,
			failed: [],
			sold: 0,
			unsold: 1,
		});
		expect(await auctionOf(id)).toMatchObject({ status: "unsold" });
		expect(await InventoryItemModel.countDocuments()).toBe(0);
		expect(await LedgerEntryModel.countDocuments()).toBe(0);
		expect(await NotificationModel.countDocuments()).toBe(0);
	});

	test("an item that left the catalogue: the bid goes back", async () => {
		const { ann, end, id, item } = await dueAuction();
		await StoreItemModel.deleteOne({ _id: item._id });
		expect((await closeDueAuctions(end)).cancelled).toBe(1);
		expect((await auctionOf(id)).status).toBe("cancelled");
		expect(await creditsOf(ann)).toBe(1000);
		expect(await ledgerSum(ann, "market.house-auction.refund")).toEqual({
			count: 1,
			sum: 450,
		});
		expect(await InventoryItemModel.countDocuments()).toBe(0);
	});
});

describe("cancelling", () => {
	test("works before the start and while nobody has bid, and logs once", async () => {
		const planned = await houseAuction({
			endsAt: inFuture(2 * DAY_MS),
			startsAt: inFuture(DAY_MS),
		});
		const running = await houseAuction();
		for (const { admin, id } of [planned, running]) {
			// biome-ignore lint/performance/noAwaitInLoops: one auction at a time
			const cancelled = await cancelHouseAuction(staffOf(admin), id);
			expect(cancelled.status).toBe("cancelled");
			const again = await cancelHouseAuction(staffOf(admin), id);
			expect(again.status).toBe("cancelled");
			expect(
				await ServerLogModel.countDocuments({
					target: `auction:${String(id)}`,
				})
			).toBe(2);
		}
		const ann = await makeUser("ann", 1000);
		await expect(placeBid(ann, running.id, 100)).rejects.toMatchObject({
			code: "AUCTION_ENDED",
		});
		expect(await closeDueAuctions(inFuture(3 * DAY_MS))).toEqual({
			cancelled: 0,
			failed: [],
			sold: 0,
			unsold: 0,
		});
		expect(await InventoryItemModel.countDocuments()).toBe(0);
		expect(await NotificationModel.countDocuments()).toBe(0);
	});

	test("after a bid the held credits go back once, with a notice", async () => {
		const { admin, id, item } = await houseAuction();
		const ann = await makeUser("ann", 1000);
		const bob = await makeUser("bob", 1000);
		await placeBid(ann, id, 100);
		await placeBid(bob, id, 450);
		const results = await Promise.all(
			Array.from({ length: 4 }, () => cancelHouseAuction(staffOf(admin), id))
		);
		expect(results.map((r) => r.status)).toEqual(
			Array.from({ length: 4 }, () => "cancelled")
		);
		expect(await creditsOf(ann)).toBe(1000);
		expect(await creditsOf(bob)).toBe(1000);
		expect(await ledgerSum(bob, "market.house-auction.refund")).toEqual({
			count: 1,
			sum: 450,
		});
		expect(await noticesOf(bob, "market.auction.cancelled")).toBe(1);
		expect(await noticesOf(ann, "market.auction.cancelled")).toBe(0);
		expect(await closeAuction(id, inFuture(3 * DAY_MS))).toBeNull();
		expect(await copiesOf(bob, item._id)).toBe(0);
		expect(await InventoryItemModel.countDocuments()).toBe(0);
	});

	test("is refused after the end", async () => {
		const { admin, end, id } = await dueAuction();
		await expect(
			cancelHouseAuction(staffOf(admin), id, end)
		).rejects.toMatchObject({ code: "AUCTION_ENDED" });
		expect((await auctionOf(id)).status).toBe("active");
	});

	test("against a bid at the same moment: no credits are lost", async () => {
		const { admin, id } = await houseAuction();
		const ann = await makeUser("ann", 1000);
		const [, cancel] = await Promise.allSettled([
			placeBid(ann, id, 100),
			cancelHouseAuction(staffOf(admin), id),
		]);
		expect(cancel.status).toBe("fulfilled");
		expect((await auctionOf(id)).status).toBe("cancelled");
		expect(await creditsOf(ann)).toBe(1000);
	});

	test("the player route does not cancel it", async () => {
		const { id } = await houseAuction();
		const ann = await makeUser("ann");
		await expect(cancelAuction(ann, id)).rejects.toMatchObject({ status: 404 });
	});
});

test("the staff list names who put it up and who won", async () => {
	const { admin, ann, end, id } = await dueAuction();
	await closeDueAuctions(end);
	const planned = await houseAuction({
		endsAt: inFuture(2 * DAY_MS),
		startsAt: inFuture(DAY_MS),
	});
	const { auctions } = await listHouseAuctions(planned.admin.userId);
	expect(auctions.map((a) => a.id)).toEqual([String(planned.id), String(id)]);
	expect(auctions[1]).toMatchObject({
		createdBy: { userId: String(admin.userId) },
		status: "sold",
		winner: { userId: String(ann.userId) },
	});
	expect(auctions[0]?.winner).toBeNull();
	// Players do not read who put it up or who won.
	const page = await auctionDetail(id, null);
	expect(page).toMatchObject({ seller: null, winner: null });
	expect(page).not.toHaveProperty("createdBy");
});
