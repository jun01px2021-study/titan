// Bans and the auction house (#535): a banned player starts nothing and bids
// on nothing, nobody bids on a banned seller's item, and a permanent ban calls
// off what the player sells or leads, with every credit and item returned.
// Requires the local replica set: bun test apps/server/src/services/market
import { describe, expect, test } from "bun:test";
import { HOUR_MS } from "@hype/contracts/auction-rules";
import { BanModel, mongoose } from "@hype/db";

import { banFromWebsite } from "../admin/bans";
import { closeDueAuctions } from "./auction-close";
import {
	auctionOf,
	creditsWithBids,
	endAt,
	noticesOf,
	runningAuction,
} from "./auction-test-helpers";
import { placeBid, startAuction } from "./auctions";
import type { Actor } from "./common";
import {
	copiesOf,
	creditsOf,
	giveItem,
	makeItem,
	makeUser,
	setupMarketDb,
} from "./exchange-test-helpers";

setupMarketDb();

const staff = {
	id: new mongoose.Types.ObjectId(),
	name: "Staff",
	steamId: "76561198000000999",
};

/** A ban by staff: permanent unless `days` is given. */
const ban = (who: Actor, days?: number) =>
	banFromWebsite(staff, {
		expiresInDays: days,
		reason: "Scamming",
		target: { id: who.userId, label: who.name, steamId: who.steamId },
	});

/** What an in-game ban of an hour leaves. */
const banRow = (who: Actor) =>
	BanModel.create({
		expiresAt: new Date(Date.now() + HOUR_MS),
		lengthSeconds: 3600,
		permanent: false,
		reason: "Cheating",
		steamId: who.steamId ?? "",
	});

describe("while a ban lasts", () => {
	test("a banned player starts no auction and places no bid", async () => {
		const { id } = await runningAuction();
		const ann = await makeUser("ann", 1000);
		const item = await makeItem(1000);
		const row = await giveItem(ann, item._id);
		await banRow(ann);
		await expect(placeBid(ann, id, 100)).rejects.toMatchObject({
			code: "BANNED",
			status: 403,
		});
		await expect(
			startAuction(ann, {
				buyout: null,
				durationMs: 24 * HOUR_MS,
				inventoryItemId: row._id,
				startPrice: 100,
			})
		).rejects.toMatchObject({ code: "BANNED" });
		expect(await creditsOf(ann)).toBe(1000);
		expect(await copiesOf(ann, item._id)).toBe(1);
	});

	test("nobody bids on a banned seller's auction", async () => {
		const { id, seller } = await runningAuction();
		const ann = await makeUser("ann", 1000);
		await banRow(seller);
		await expect(placeBid(ann, id, 100)).rejects.toMatchObject({
			code: "PARTNER_BANNED",
			status: 409,
		});
	});

	test("a side that is banned at the end: the bid and the item go back", async () => {
		const { id, item, seller } = await runningAuction();
		const ann = await makeUser("ann", 1000);
		await placeBid(ann, id, 500);
		await ban(ann, 3);
		expect((await auctionOf(id)).status).toBe("active");
		const end = new Date();
		await endAt(id, end);
		expect((await closeDueAuctions(end)).cancelled).toBe(1);
		expect(await creditsOf(ann)).toBe(1000);
		expect(await copiesOf(seller, item._id)).toBe(1);
		expect(await noticesOf(seller, "market.auction.cancelled")).toBe(1);
	});
});

describe("a permanent ban", () => {
	test("of the seller calls the auction off and refunds the leader", async () => {
		const { id, item, seller } = await runningAuction();
		const ann = await makeUser("ann", 1000);
		await placeBid(ann, id, 500);
		const total = await creditsWithBids();
		await ban(seller);
		expect((await auctionOf(id)).status).toBe("cancelled");
		expect(await creditsOf(ann)).toBe(1000);
		expect(await copiesOf(seller, item._id)).toBe(1);
		expect(await creditsWithBids()).toBe(total);
		expect(await noticesOf(ann, "market.auction.cancelled")).toBe(1);
	});

	test("of the leader calls it off too; an outbid player's ban does not", async () => {
		const led = await runningAuction();
		const lost = await runningAuction();
		const ann = await makeUser("ann", 1000);
		const bob = await makeUser("bob", 1000);
		await placeBid(ann, led.id, 500);
		await placeBid(ann, lost.id, 100);
		await placeBid(bob, lost.id, 200);
		await ban(ann);
		expect((await auctionOf(led.id)).status).toBe("cancelled");
		expect(await copiesOf(led.seller, led.item._id)).toBe(1);
		expect(await creditsOf(ann)).toBe(1000);
		expect(await auctionOf(lost.id)).toMatchObject({
			currentBid: 200,
			status: "active",
		});
	});
});
