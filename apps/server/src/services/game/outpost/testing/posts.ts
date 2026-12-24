// The players and listings the Outpost tests start from, on a site of their own.
import { afterAll, beforeAll, beforeEach } from "bun:test";
import {
	InventoryItemModel,
	ProfileModel,
	StoreItemModel,
	Tf2ListingModel,
	TradePostModel,
	UserModel,
} from "@hype/db";

import type { App } from "../../../../app";
import { invalidateStoreCatalog } from "../../../inventory/catalog-cache";
import { createPost } from "../../../market/trade-post-write";
import { setTradingDeps } from "../../../tf2/trading/live-deps";
import {
	createTestBoard,
	key,
	offerLink,
	scattergun,
	unusualCaptain,
} from "../../../tf2/trading/testing/board";
import { clearGameDb, setupGameTests } from "../../testing/setup";
import { createSimServer, type SimServer } from "../../testing/sim";

export const SELLER = "76561198000000411";
export const BUYER = "76561198000000412";
/** Has listings, but plays on no server. */
export const AWAY = "76561198000000413";
export const MINUTE_MS = 60_000;
const OLD_ACCOUNT_MS = 30 * 24 * 60 * MINUTE_MS;

/** Call at the top of a test file: an empty site before every test. */
export function outpostSite(): () => App {
	let app: App;

	beforeAll(async () => {
		app = await setupGameTests([
			"TradePost",
			"InventoryItem",
			"StoreItem",
			"Tf2TradePost",
			"TradeBan",
			"Block",
			"RateLimit",
		]);
		setTradingDeps(createTestBoard().deps);
	}, 120_000);

	afterAll(() => {
		setTradingDeps(null);
	});

	beforeEach(async () => {
		await clearGameDb();
		invalidateStoreCatalog();
	});

	return () => app;
}

export async function profileOf(steamId: string) {
	const profile = await ProfileModel.findOne({ steamId }).lean();
	if (!profile) {
		throw new Error(`the sim did not create the profile of ${steamId}`);
	}
	return profile;
}

/**
 * A server with two players; AWAY was there before them and left. Never three
 * at once: a server that reported no player count may open two sessions, and
 * the third start would only be retried (../../core/presence-admission.ts).
 */
export async function serverWithPlayers(app: App): Promise<SimServer> {
	const sim = await createSimServer(app);
	sim.connect(AWAY, "Away");
	await sim.flush();
	sim.disconnect(AWAY);
	await sim.flush();
	sim.connect(SELLER, "Seller");
	sim.connect(BUYER, "Buyer");
	await sim.flush();
	return sim;
}

/** A titan post: an Unusual Team Captain for 2 gems or offers. */
export async function titanPost(steamId: string, minutesAgo: number) {
	const { userId } = await profileOf(steamId);
	// The items of a new account are on hold (#483).
	await UserModel.updateOne(
		{ _id: userId },
		{ $set: { createdAt: new Date(Date.now() - OLD_ACCOUNT_MS) } }
	);
	const hat = await StoreItemModel.create({
		name: "Team Captain",
		price: 1000,
		quality: "Unusual",
	});
	const row = await InventoryItemModel.create({
		itemId: hat._id,
		steamId,
		userId,
	});
	const post = await createPost(
		{ name: "Seller", steamId, userId },
		{
			allowOffers: true,
			hasCredits: 0,
			hasGems: 0,
			hasItems: [String(row._id)],
			notes: "",
			wants: [{ amount: 2, kind: "gems" }, { kind: "offers" }],
		}
	);
	await TradePostModel.updateOne(
		{ _id: post.id },
		{ $set: { bumpedAt: new Date(Date.now() - minutesAgo * MINUTE_MS) } }
	);
	return { code: post.code, id: post.id, itemId: row._id };
}

/** A TF2 listing: a Burning Flames Team Captain and two Scatterguns for keys. */
export async function tf2Listing(steamId: string, minutesAgo: number) {
	const { userId } = await profileOf(steamId);
	const listing = await Tf2ListingModel.create({
		bumpedAt: new Date(Date.now() - minutesAgo * MINUTE_MS),
		haves: [unusualCaptain("1"), scattergun("2"), scattergun("3")],
		note: "",
		ownerId: userId,
		ownerSteamId: steamId,
		tradeOfferUrl: offerLink(steamId),
		wants: [
			{ item: key("4"), kind: "item", quantity: 65 },
			{ kind: "offers", text: "any  unusual" },
		],
	});
	return String(listing._id);
}
