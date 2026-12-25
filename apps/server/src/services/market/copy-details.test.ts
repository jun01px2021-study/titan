// Every market view shows the copy, not the catalog item (#1621): its effect,
// level and serial come through in listings, sales, trades, posts and mystery
// boxes, and a Gift Wrap present of somebody else (#1351) says nothing about
// the item in it.
// Requires the local replica set: bun test apps/server/src/services/market
import { describe, expect, test } from "bun:test";
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";
import { InventoryItemModel, NotificationModel } from "@hype/db";

import type { Actor, Id } from "./common";
import { buyListing, createListing, listingsForItem } from "./listings";
import {
	makeItem,
	makeTrader,
	offerInput,
	setupMarketDatabase,
} from "./market.fixtures";
import {
	buyMysterybox,
	createMysterybox,
	stakeItemsForBox,
} from "./mysteryboxes";
import { mySales } from "./sales";
import { input } from "./testing/trade-posts";
import {
	getOrCreateSecret,
	partnerInventory,
	tradeInventory,
} from "./trade-partner";
import { requirePost } from "./trade-post-list";
import { postOfferContext } from "./trade-post-offers";
import { toPostView } from "./trade-post-views";
import { createPost } from "./trade-post-write";
import { getOffer } from "./trade-views";
import { sendOffer } from "./trades";

setupMarketDatabase();

const EFFECT = 13;
const COPY = { level: 42, unusual: { id: EFFECT } };

/** A copy with a level and an effect, and with `wrapped` its present. */
const giveCopy = (owner: Actor, itemId: Id, wrapped = false) =>
	InventoryItemModel.create({
		itemId,
		level: 42,
		steamId: owner.steamId,
		unusual: EFFECT,
		userId: owner.userId,
		...(wrapped ? { wrap: { at: new Date(), by: owner.userId } } : {}),
	});

/** Nothing in `view` tells which item is in the present. */
function expectPresent(
	view: { id: string; name: string; price: number } | null | undefined,
	itemId: Id
) {
	expect(view).toMatchObject({ id: "", name: PRESENT_NAME, price: 0 });
	const sent = JSON.stringify(view);
	expect(sent).not.toContain("Cool Hat");
	expect(sent).not.toContain(String(itemId));
	expect(view).not.toHaveProperty("level");
	expect(view).not.toHaveProperty("unusual");
}

describe("the copy on the Marketplace", () => {
	test("a listing, its purchase and both sales lists show it", async () => {
		const seller = await makeTrader("seller");
		const buyer = await makeTrader("buyer", { credits: 1000 });
		const item = await makeItem(1000);
		const copy = await giveCopy(seller, item._id);
		const made = await createListing(seller, copy._id, 500);
		expect(made.item).toMatchObject(COPY);
		const [listed] = (await listingsForItem(item._id)).items;
		expect(listed?.item).toMatchObject(COPY);
		expect(listed?.item?.serial).toBe(listed?.serial);
		// Next to another copy of the buyer's, the answer names the bought one,
		// also when it is asked again (#2058).
		const own = await giveCopy(buyer, item._id);
		const bought = await buyListing(buyer, made.id);
		expect(bought.item).toMatchObject(COPY);
		const fresh = await InventoryItemModel.findOne({
			_id: { $ne: own._id },
			userId: buyer.userId,
		}).lean();
		expect(bought.copyId).toBe(String(fresh?._id));
		expect((await buyListing(buyer, made.id)).copyId).toBe(bought.copyId);
		await InventoryItemModel.deleteOne({ _id: fresh?._id });
		expect((await buyListing(buyer, made.id)).copyId).toBeNull();
		for (const [who, side] of [
			[buyer, "bought"],
			[seller, "sold"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one side after the other
			const [sale] = (await mySales(who.userId, side)).items;
			expect(sale?.item).toMatchObject(COPY);
		}
	});

	test("the seller's notification names its effect and level", async () => {
		const seller = await makeTrader("seller");
		const buyer = await makeTrader("buyer", { credits: 1000 });
		const item = await makeItem(1000);
		const copy = await giveCopy(seller, item._id);
		const made = await createListing(seller, copy._id, 500);
		await buyListing(buyer, made.id);
		const note = await NotificationModel.findOne({
			recipientId: seller.userId,
			type: "market.listing.sold",
		}).lean();
		expect(note?.message).toContain("Level 42");
		expect(note?.message).toContain("Unusual Effect: Burning Flames");
	});

	test("a mystery box shows it to the seller and to the buyer", async () => {
		const seller = await makeTrader("seller");
		const buyer = await makeTrader("buyer", { credits: 1000 });
		const item = await makeItem(1000);
		const copy = await giveCopy(seller, item._id);
		const [stake] = await stakeItemsForBox(seller.userId);
		expect(stake?.item).toMatchObject(COPY);
		const box = await createMysterybox(seller, {
			itemIds: [String(copy._id)],
			message: "",
			name: "Box",
			priceCents: 500,
		});
		const bought = await buyMysterybox(buyer, box.id);
		expect(bought.items[0]?.item).toMatchObject(COPY);
	});
});

describe("the copy in trades and posts", () => {
	async function setup(wrapped = false) {
		const owner = await makeTrader("owner");
		const partner = await makeTrader("partner");
		const item = await makeItem(1000);
		const copy = await giveCopy(owner, item._id, wrapped);
		const inv = String(copy._id);
		const offer = await sendOffer(
			owner,
			offerInput(partner, await getOrCreateSecret(partner.userId), {
				myItems: [inv],
			})
		);
		return { inv, item, offer, owner, partner };
	}

	test("inventories and offers show its effect and level", async () => {
		const { offer, owner, partner } = await setup();
		const [own] = await tradeInventory(owner.userId);
		expect(own?.item).toMatchObject(COPY);
		const seen = await getOffer(partner.userId, offer.id);
		expect(seen.sender.items[0]?.item).toMatchObject(COPY);
	});

	test("a present is hidden from the partner and shown to who wrapped it", async () => {
		const { item, offer, owner, partner } = await setup(true);
		const theirs = await partnerInventory(
			partner.userId,
			String(owner.userId),
			await getOrCreateSecret(owner.userId)
		);
		expectPresent(theirs.items[0]?.item, item._id);
		const [seen] = (await getOffer(partner.userId, offer.id)).sender.items;
		expectPresent(seen?.item, item._id);
		expect(seen?.serial).toBeNull();
		const [own] = (await getOffer(owner.userId, offer.id)).sender.items;
		expect(own?.item).toMatchObject({ ...COPY, id: String(item._id) });
	});

	test("a post shows the copy, and a present without its price", async () => {
		const owner = await makeTrader("owner");
		const visitor = await makeTrader("visitor");
		const item = await makeItem(1000);
		const plain = String((await giveCopy(owner, item._id))._id);
		const present = String((await giveCopy(owner, item._id, true))._id);
		const made = await createPost(owner, input({ hasItems: [plain, present] }));
		const post = await requirePost(made.id);
		const { has } = await toPostView(post, visitor.userId);
		const [shown, hidden] = has.items;
		expect(shown?.item).toMatchObject(COPY);
		expectPresent(hidden?.item, item._id);
		expect(hidden).not.toHaveProperty("marketPrice");
		const context = await postOfferContext(post, visitor.userId);
		expect(context.items[0]?.item).toMatchObject(COPY);
		expectPresent(context.items[1]?.item, item._id);
	});
});
