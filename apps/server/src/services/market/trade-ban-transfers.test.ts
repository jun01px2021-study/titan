// Trade bans and the Marketplace (#1695): nothing leaves or reaches the player
// while the ban lasts, what it closes in its own transaction, that their own
// items can always be taken back, and that it refuses nothing once it is over.
// Requires the local replica set: bun test apps/server/src/services/market
import { describe, expect, test } from "bun:test";
import {
	InventoryItemModel,
	MarketBuyOrderModel,
	MarketListingModel,
	mongoose,
	NotificationModel,
	TradeBanModel,
	TradeOfferModel,
	UserModel,
} from "@hype/db";

import { giveTradeBan, liftTradeBan } from "../admin/trade-bans";
import { sellToBuyOrder } from "./buy-order-fill";
import { placeBuyOrder } from "./buy-orders";
import type { Actor } from "./common";
import { buyListing, createListing, removeListing } from "./listings";
import {
	balanceOf,
	giveItem,
	makeItem,
	makeTrader,
	offerInput,
	setupMarketDatabase,
} from "./market.fixtures";
import { getOrCreateSecret } from "./trade-partner";
import { createPost } from "./trade-post-write";
import { acceptOffer, sendOffer } from "./trades";

setupMarketDatabase();

const DAY = 86_400_000;
const OWN = { code: "TRADE_BANNED", status: 403 };
const OTHER = { code: "PARTNER_BANNED", status: 409 };
const staff = {
	id: new mongoose.Types.ObjectId(),
	name: "Staff",
	role: "admin" as const,
	steamId: "76561198000000999",
};

const tradeBan = (who: Actor, days: number | null = 7, now = new Date()) =>
	giveTradeBan(
		staff,
		{ id: String(who.userId), name: who.name, steamId: who.steamId ?? "" },
		{ days, reason: "Scamming" },
		now
	);

const ownerOf = async (inventoryItemId: unknown) =>
	String((await InventoryItemModel.findById(inventoryItemId).lean())?.userId);

test("a trade ban cancels the open offers, and neither side trades until it is lifted", async () => {
	const alice = await makeTrader("alice", { credits: 1000 });
	const bob = await makeTrader("bob");
	const item = await makeItem(1000);
	const hat = await giveItem(alice, item._id);
	const input = offerInput(bob, await getOrCreateSecret(bob.userId), {
		myCredits: 100,
		myItems: [String(hat._id)],
	});
	const { id } = await sendOffer(alice, input);
	const given = await tradeBan(alice);
	expect((await TradeOfferModel.findById(id).lean())?.status).toBe("cancelled");
	expect(await ownerOf(hat._id)).toBe(String(alice.userId));
	expect(await balanceOf(alice)).toMatchObject({ credits: 1000 });
	await expect(sendOffer(alice, input)).rejects.toMatchObject(OWN);
	const toAlice = offerInput(alice, await getOrCreateSecret(alice.userId), {
		theirCredits: 1,
	});
	await expect(sendOffer(bob, toAlice)).rejects.toMatchObject(OTHER);
	await liftTradeBan(staff, given.id, "Paid the items back");
	const again = await sendOffer(alice, input);
	expect(await acceptOffer(bob, again.id)).toMatchObject({
		status: "accepted",
	});
	expect(await ownerOf(hat._id)).toBe(String(bob.userId));
});

describe("what the player has open", () => {
	test("stays up, nobody can use it, and it works again after the ban", async () => {
		const alice = await makeTrader("alice", { credits: 5000 });
		const bob = await makeTrader("bob", { credits: 5000 });
		const item = await makeItem(1000);
		const wanted = await makeItem(800, "Wanted Hat");
		const listing = await createListing(
			alice,
			(await giveItem(alice, item._id))._id,
			900
		);
		const order = await placeBuyOrder(alice, {
			itemId: wanted._id,
			priceCents: 500,
			quantity: 1,
		});
		const sold = await giveItem(bob, wanted._id);
		const { id } = await tradeBan(alice);
		await expect(buyListing(bob, listing.id)).rejects.toMatchObject(OTHER);
		await expect(sellToBuyOrder(bob, sold._id, 500)).rejects.toMatchObject({
			code: "NO_BUY_ORDER",
		});
		expect((await MarketListingModel.findById(listing.id).lean())?.status).toBe(
			"active"
		);
		expect((await MarketBuyOrderModel.findById(order.id).lean())?.status).toBe(
			"open"
		);
		expect(await balanceOf(bob)).toMatchObject({ credits: 5000 });
		// The end date alone ends it: nothing has to run.
		await TradeBanModel.updateOne(
			{ _id: id },
			{ $set: { expiresAt: new Date(Date.now() - 1000) } }
		);
		await buyListing(bob, listing.id);
		await sellToBuyOrder(bob, sold._id, 500);
		expect(await ownerOf(sold._id)).toBe(String(alice.userId));
	});

	test("can be taken back during the ban, and nothing new can be opened", async () => {
		const alice = await makeTrader("alice", { credits: 5000 });
		const item = await makeItem(1000);
		const hat = await giveItem(alice, item._id);
		const listing = await createListing(alice, hat._id, 900);
		await tradeBan(alice, null);
		await removeListing(alice, listing.id);
		// An unlisted copy comes back as a new row.
		const [back, ...more] = await InventoryItemModel.find({
			itemId: item._id,
			userId: alice.userId,
		}).lean();
		expect(more).toHaveLength(0);
		const copy = String(back?._id);
		await expect(createListing(alice, copy, 900)).rejects.toMatchObject(OWN);
		await expect(
			placeBuyOrder(alice, { itemId: item._id, priceCents: 500, quantity: 1 })
		).rejects.toMatchObject(OWN);
		await expect(
			createPost(alice, {
				allowOffers: true,
				hasCredits: 0,
				hasGems: 0,
				hasItems: [copy],
				notes: "",
				wants: [{ kind: "offers" }],
			})
		).rejects.toMatchObject(OWN);
	});
});

test("one trade ban at a time; a new one after the first has ended", async () => {
	const alice = await makeTrader("alice");
	// The row that two staff members at the same moment both lock.
	await UserModel.create({
		_id: alice.userId,
		email: `${alice.steamId}@test.invalid`,
		name: alice.name,
		steamId: alice.steamId,
	});
	await tradeBan(alice, 1, new Date(Date.now() - 2 * DAY));
	const both = await Promise.allSettled([tradeBan(alice), tradeBan(alice)]);
	expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
	await expect(tradeBan(alice)).rejects.toMatchObject({
		code: "ALREADY_TRADE_BANNED",
		status: 409,
	});
	expect(await TradeBanModel.countDocuments({})).toBe(2);
	expect(
		await NotificationModel.countDocuments({ type: "trade-ban.given" })
	).toBe(2);
});
