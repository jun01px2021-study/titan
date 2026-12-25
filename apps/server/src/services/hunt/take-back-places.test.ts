// A Hunt Card that goes back into play while something holds it (#2027): the
// listing, auction, bundle, trade offer or present is closed first, nobody
// pays for a card they don't get, and what a game holds waits.
//
// Run: bun test src/services/hunt/take-back-places.test.ts
import {
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { HOUR_MS } from "@hype/contracts/auction-rules";
import {
	BankItemModel,
	CollectionSlotModel,
	InventoryItemModel,
	MarketAuctionModel,
	MarketListingModel,
	MysteryboxModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	StoreItemModel,
	TradeOfferModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { slotIntoCollection } from "../inventory/collection";
import { eventsOf } from "../inventory/history-test-helpers";
import { holdItems } from "../inventory/holds";
import { grantItems } from "../inventory/items";
import { placeBid, startAuction } from "../market/auctions";
import { createListing } from "../market/listings";
import { createMysterybox } from "../market/mysteryboxes";
import { getOrCreateSecret } from "../market/trade-partner";
import { sendOffer } from "../market/trades";
import {
	cardRow,
	findCard,
	HUNT_TEST_MODELS,
	later,
	look,
	makePlayer,
	makeServer,
	type Player,
	runHunt,
	setRun,
} from "./hunt.fixtures";
import { previewReturns } from "./take-back";

setDefaultTimeout(30_000);

let sam: Player;
let kim: Player;
let server: string;
let found: Date;
let serial: number;
/** Sam's inventory row with the card. */
let copyId: string;

/** Four days, the notice, seven days: the card is due and goes back. */
async function runOut(back = 1): Promise<void> {
	expect(await look(later(found, 4.01), { server })).toMatchObject({
		warned: 1,
	});
	expect(await look(later(found, 7.01), { server })).toEqual({
		back,
		due: 1,
		warned: 0,
	});
}

/** Where the card is said to be while it is held. */
const placeNow = async () =>
	(await previewReturns(later(found, 1))).cards[0]?.place;

async function expectGone(): Promise<void> {
	expect(await cardRow(1)).toMatchObject({ foundBy: null, serial: null });
	expect(await InventoryItemModel.countDocuments({ serial })).toBe(0);
	expect(await BankItemModel.countDocuments({ deleted: false, serial })).toBe(
		0
	);
	expect(
		await MarketListingModel.countDocuments({
			"snapshot.serial": serial,
			status: "active",
		})
	).toBe(0);
	expect((await eventsOf(serial)).at(-1)).toBe("revoked");
}

/** Something else of Sam's, which has to stay. */
async function otherItem(): Promise<string> {
	const hat = await StoreItemModel.create({
		name: "Plain Hat",
		price: 1000,
		quality: "Rare",
	});
	const [id] = await grantItems(sam, hat._id, 1, undefined, {
		cause: { origin: "chest" },
	});
	return String(id);
}

beforeAll(async () => {
	await setupGameTests(HUNT_TEST_MODELS);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	sam = await makePlayer("76561198358700101");
	kim = await makePlayer("76561198358700102");
	server = await makeServer();
	await runHunt();
	await setRun({ returns: true });
	serial = await findCard(sam, 1);
	found = (await cardRow(1)).foundAt ?? new Date();
	const row = await InventoryItemModel.findOne({ serial }).lean();
	copyId = String(row?._id);
	await look(later(found, 0.001), { server });
});

test("for sale: it counts for the seller, and the listing comes down", async () => {
	await createListing(sam, copyId, 500);
	const other = await otherItem();
	await createListing(sam, other, 700);
	expect(await placeNow()).toBe("listing");
	await runOut();
	await expectGone();
	const left = await MarketListingModel.find({ status: "active" }).lean();
	expect(left.map(({ price }) => price)).toEqual([700]);
});

test("in an auction: the leading bid goes back", async () => {
	await ProfileModel.updateOne(
		{ userId: kim.userId },
		{ $set: { credits: 1000 } }
	);
	const auction = await startAuction(sam, {
		buyout: null,
		durationMs: 24 * HOUR_MS,
		inventoryItemId: copyId,
		startPrice: 100,
	});
	await placeBid(kim, auction._id, 100);
	const credits = async (player: Player) =>
		(await ProfileModel.findOne({ userId: player.userId }).lean())?.credits;
	expect(await credits(kim)).toBe(900);
	expect(await placeNow()).toBe("auction");
	await runOut();
	await expectGone();
	expect(await credits(kim)).toBe(1000);
	expect(await credits(sam)).toBe(0);
	const after = await MarketAuctionModel.findById(auction._id).lean();
	expect(after?.status).not.toBe("active");
});

test("in a bundle: the other items go back to the seller", async () => {
	const other = await otherItem();
	const box = await createMysterybox(sam, {
		itemIds: [copyId, other],
		message: "",
		name: "Box",
		priceCents: 900,
	});
	expect(await placeNow()).toBe("bundle");
	await runOut();
	await expectGone();
	expect((await MysteryboxModel.findById(box.id).lean())?.status).toBe(
		"cancelled"
	);
	const left = await InventoryItemModel.find({ userId: sam.userId }).lean();
	expect(left.map(({ _id }) => String(_id))).toEqual([other]);
});

test("in a trade offer: the offer is cancelled and the partner is told", async () => {
	const offer = await sendOffer(sam, {
		message: "",
		myCredits: 0,
		myGems: 0,
		myItems: [copyId],
		partner: String(kim.userId),
		secret: await getOrCreateSecret(kim.userId),
		theirCredits: 0,
		theirGems: 0,
		theirItems: [],
	});
	await runOut();
	await expectGone();
	expect((await TradeOfferModel.findById(offer.id).lean())?.status).toBe(
		"cancelled"
	);
	expect(
		await NotificationModel.countDocuments({
			recipientId: kim.userId,
			type: "trade.cancelled",
		})
	).toBe(1);
});

test("wrapped as a present: it goes back too", async () => {
	await InventoryItemModel.collection.updateOne(
		{ serial },
		{ $set: { wrap: { at: new Date() } } }
	);
	expect(await placeNow()).toBe("wrapped");
	await runOut();
	await expectGone();
});

test("in the collection book: it leaves the book", async () => {
	await slotIntoCollection(sam, copyId);
	expect(await placeNow()).toBe("collection");
	await runOut();
	await expectGone();
	expect(await CollectionSlotModel.countDocuments()).toBe(0);
});

test("in a game: it waits until the game is over", async () => {
	await withTransaction((session) =>
		holdItems(
			sam.userId,
			[copyId],
			{ refId: new mongoose.Types.ObjectId(), refType: "Coinflip" },
			session
		)
	);
	expect(await placeNow()).toBe("elsewhere");
	await runOut(0);
	expect(await cardRow(1)).toMatchObject({ serial });
	expect(await BankItemModel.countDocuments({ deleted: false, serial })).toBe(
		1
	);
});
