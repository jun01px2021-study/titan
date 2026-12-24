// The end of an auction (#535): sold, unsold or called off, exactly once, also
// when the close runs twice, runs against a late bid or fails half way.
// Requires the local replica set: bun test apps/server/src/services/market
import { afterEach, describe, expect, test } from "bun:test";
import {
	LedgerEntryModel,
	MarketSaleModel,
	NotificationModel,
	StoreItemModel,
} from "@hype/db";

import { closeAuction, closeDueAuctions } from "./auction-close";
import {
	auctionOf,
	copiesWithHeld,
	creditsWithBids,
	endAt,
	ledgerSum,
	noticesOf,
	runningAuction,
} from "./auction-test-helpers";
import { cancelAuction, placeBid } from "./auctions";
import {
	copiesOf,
	creditsOf,
	fulfilled,
	makeUser,
	setupMarketDb,
} from "./exchange-test-helpers";
import { type ArmedFailpoint, failOnCall } from "./testing/failpoint";

setupMarketDb();

let armed: ArmedFailpoint | null = null;
afterEach(() => {
	armed?.restore();
	armed = null;
});

/** An auction that ann leads with $5.00 and whose time is up at `end`. */
async function dueAuction() {
	const made = await runningAuction();
	const ann = await makeUser("ann", 1000);
	await placeBid(ann, made.id, 500);
	const end = new Date();
	await endAt(made.id, end);
	return { ...made, ann, end };
}

describe("the close job", () => {
	test("gives the item to the leader and the credits to the seller", async () => {
		const { ann, end, id, item, seller } = await dueAuction();
		const total = await creditsWithBids();
		expect(await closeDueAuctions(end)).toEqual({
			cancelled: 0,
			failed: [],
			sold: 1,
			unsold: 0,
		});
		expect(await copiesOf(ann, item._id)).toBe(1);
		expect(await creditsOf(ann)).toBe(500);
		expect(await creditsOf(seller)).toBe(500);
		expect(await creditsWithBids()).toBe(total);
		const auction = await auctionOf(id);
		expect(auction.status).toBe("sold");
		expect(String(auction.winnerId)).toBe(String(ann.userId));
		expect(
			await MarketSaleModel.findOne({ auctionId: id }).lean()
		).toMatchObject({ price: 500, source: "auction" });
		expect(await noticesOf(ann, "market.auction.won")).toBe(1);
		expect(await noticesOf(seller, "market.auction.sold")).toBe(1);
	});

	test("without a bid the item returns to the seller", async () => {
		const { id, item, seller } = await runningAuction();
		const end = new Date();
		await endAt(id, end);
		expect((await closeDueAuctions(end)).unsold).toBe(1);
		expect(await copiesOf(seller, item._id)).toBe(1);
		expect(await noticesOf(seller, "market.auction.unsold")).toBe(1);
		expect(await LedgerEntryModel.countDocuments()).toBe(0);
	});

	test("leaves an auction that still runs or was cancelled alone", async () => {
		const running = await runningAuction();
		const cancelled = await runningAuction();
		await cancelAuction(cancelled.seller, cancelled.id);
		await endAt(cancelled.id, new Date(Date.now() - 1000));
		const result = await closeDueAuctions(new Date());
		expect(result).toEqual({ cancelled: 0, failed: [], sold: 0, unsold: 0 });
		expect((await auctionOf(running.id)).status).toBe("active");
		expect(await copiesOf(cancelled.seller, cancelled.item._id)).toBe(1);
	});

	test("run again and run many times at once: it pays once", async () => {
		const { ann, end, id, item, seller } = await dueAuction();
		const results = await Promise.allSettled(
			Array.from({ length: 6 }, () => closeAuction(id, end))
		);
		expect(fulfilled(results).filter(Boolean)).toHaveLength(1);
		expect(await closeAuction(id, new Date())).toBeNull();
		expect(await creditsOf(seller)).toBe(500);
		expect(await copiesOf(ann, item._id)).toBe(1);
		expect(await ledgerSum(seller, "market.auction.sold")).toEqual({
			count: 1,
			sum: 500,
		});
		expect(await MarketSaleModel.countDocuments()).toBe(1);
	});

	test("a close that fails half way changes nothing, and the next one finishes", async () => {
		const { ann, end, id, item, seller } = await dueAuction();
		const total = await creditsWithBids();
		// The notifications are the last write: item, credits and sale are done.
		armed = failOnCall(NotificationModel, "insertMany");
		const failed = await closeDueAuctions(end);
		expect(failed.failed.map((f) => f.id)).toEqual([String(id)]);
		expect((await auctionOf(id)).status).toBe("active");
		expect(await creditsOf(seller)).toBe(0);
		expect(await copiesOf(ann, item._id)).toBe(0);
		expect(await copiesWithHeld(item._id)).toBe(1);
		expect(await creditsWithBids()).toBe(total);
		armed.restore();
		expect((await closeDueAuctions(end)).sold).toBe(1);
		expect(await creditsOf(seller)).toBe(500);
		expect(await copiesOf(ann, item._id)).toBe(1);
	});

	test("one auction that fails does not hold up the others", async () => {
		const first = await dueAuction();
		const second = await dueAuction();
		armed = failOnCall(NotificationModel, "insertMany");
		const now = new Date();
		const result = await closeDueAuctions(now, 1);
		expect(result.failed).toHaveLength(1);
		expect(result.sold).toBe(1);
		armed.restore();
		expect((await closeDueAuctions(now)).sold).toBe(1);
		expect(await creditsOf(first.seller)).toBe(500);
		expect(await creditsOf(second.seller)).toBe(500);
	});

	test("an item staff took off the Marketplace: bid and item go back", async () => {
		const { ann, end, id, item, seller } = await dueAuction();
		await StoreItemModel.updateOne(
			{ _id: item._id },
			{ $set: { isMarketable: false } }
		);
		expect((await closeDueAuctions(end)).cancelled).toBe(1);
		expect((await auctionOf(id)).status).toBe("cancelled");
		expect(await creditsOf(ann)).toBe(1000);
		expect(await creditsOf(seller)).toBe(0);
		expect(await copiesOf(seller, item._id)).toBe(1);
	});
});

describe("a bid at the end", () => {
	test("at the very moment of the end it is too late", async () => {
		const { end, id } = await dueAuction();
		const bob = await makeUser("bob", 1000);
		await expect(placeBid(bob, id, 600, () => end)).rejects.toMatchObject({
			code: "AUCTION_ENDED",
		});
		expect(await creditsOf(bob)).toBe(1000);
	});

	test("one that got in first moves the end, so the close does nothing", async () => {
		const { end, id } = await dueAuction();
		const bob = await makeUser("bob", 1000);
		await placeBid(bob, id, 600, () => new Date(end.getTime() - 1));
		expect(await closeAuction(id, end)).toBeNull();
		expect(await auctionOf(id)).toMatchObject({
			currentBid: 600,
			status: "active",
		});
	});

	test("the bid and the close at once: one of the two wins, nothing is lost", async () => {
		for (let round = 0; round < 4; round += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one race at a time
			const { ann, end, id, item, seller } = await dueAuction();
			const bob = await makeUser("bob", 1000);
			const total = await creditsWithBids();
			const [bid] = await Promise.allSettled([
				placeBid(bob, id, 600, () => new Date(end.getTime() - 1)),
				closeAuction(id, end),
			]);
			const auction = await auctionOf(id);
			if (bid.status === "fulfilled") {
				expect(auction).toMatchObject({ currentBid: 600, status: "active" });
				expect(await creditsOf(ann)).toBe(1000);
				expect(await creditsOf(bob)).toBe(400);
				expect(await creditsOf(seller)).toBe(0);
			} else {
				expect(bid.reason).toMatchObject({ code: "AUCTION_ENDED" });
				expect(auction).toMatchObject({ currentBid: 500, status: "sold" });
				expect(await creditsOf(bob)).toBe(1000);
				expect(await creditsOf(seller)).toBe(500);
				expect(await copiesOf(ann, item._id)).toBe(1);
			}
			expect(await creditsWithBids()).toBe(total);
			expect(await copiesWithHeld(item._id)).toBe(1);
		}
	});
});
