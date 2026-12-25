// The trade offers menu (#1935): which offers it lists, what it says about
// them, the presence and trust rules, and that reading changes nothing.
import { beforeAll, beforeEach, expect, test } from "bun:test";

import {
	StoreItemModel,
	TRADE_TAX_SETTINGS_KEY,
	TradeOfferModel,
	TradeTaxSettingsModel,
} from "@hype/db";
import { credit } from "@hype/db/lib/wallet";
import { GAME_OFFERS_MAX, type GameOffersResponse } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	give,
	inventoryOf,
	makeItem,
	makePlayer,
	type TestPlayer,
} from "../../birthday-gifts/test-helpers";
import { getOrCreateSecret } from "../../market/trade-partner";
import { declineOffer, sendOffer } from "../../market/trades";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { listGameOffers } from "./offers";
import { getJson, resetPlayersChat } from "./testing";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["InventoryItem", "TradeOffer"]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
});

async function serverWith(
	player: TestPlayer,
	options: Parameters<typeof createSimServer>[1] = {}
): Promise<SimServer> {
	const sim = await createSimServer(app, options);
	sim.connect(player.steamId, player.name);
	await sim.heartbeat();
	await sim.flush();
	return sim;
}

const list = (sim: SimServer, player: TestPlayer) =>
	getJson<GameOffersResponse>(sim, `/players/${player.steamId}/offers`);

/** An offer of one new item, plus and for what `extra` says. */
async function offerTo(
	from: TestPlayer,
	to: TestPlayer,
	extra: Partial<Parameters<typeof sendOffer>[1]> = {}
) {
	const itemId = await makeItem();
	const sent = await sendOffer(from, {
		message: "",
		myCredits: 0,
		myGems: 0,
		myItems: await give(from, itemId),
		partner: to.userId,
		secret: await getOrCreateSecret(to.userId),
		theirCredits: 0,
		theirGems: 0,
		theirItems: [],
		...extra,
	});
	const item = await StoreItemModel.findById(itemId).lean();
	return { id: String(sent.id), name: item?.name ?? "" };
}

test("an open offer says who sent it, what comes and what goes", async () => {
	const [from, to] = await Promise.all([
		makePlayer({ name: "Sender" }),
		makePlayer(),
	]);
	await credit(to.userId, "credits", 500, { reason: "test" });
	const wanted = await makeItem();
	const offer = await offerTo(from, to, {
		message: "deal?",
		theirCredits: 500,
		theirItems: await give(to, wanted),
	});
	const wantedName = (await StoreItemModel.findById(wanted).lean())?.name;
	const stored = await TradeOfferModel.findById(offer.id).lean();
	const sim = await serverWith(to);

	const { body, status } = await list(sim, to);
	expect(status).toBe(200);
	expect(body.more).toBe(false);
	expect(body.items).toHaveLength(1);
	expect(body.items[0]).toMatchObject({
		expiresAt: Math.floor((stored?.expiresAt.getTime() ?? 0) / 1000),
		from: "Sender",
		get: offer.name,
		id: offer.id,
		message: "deal?",
	});
	expect(body.items[0]?.give).toContain(wantedName as string);
	expect(body.items[0]?.give).toContain("$5.00 credits");

	// Reading answers nothing: the offer waits and the items did not move.
	const after = await TradeOfferModel.findById(offer.id).lean();
	expect(after?.status).toBe("pending");
	expect(await inventoryOf(to)).toHaveLength(1);
});

test("an offer that asks for nothing back gives an empty side", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	const offer = await offerTo(from, to);
	const { items } = await listGameOffers(to.steamId);
	expect(items).toMatchObject([{ get: offer.name, give: "", message: "" }]);
});

test("credits are shown after the trade tax", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	await credit(from.userId, "credits", 1000, { reason: "test" });
	await TradeTaxSettingsModel.create({
		key: TRADE_TAX_SETTINGS_KEY,
		percent: 10,
	});
	try {
		await offerTo(from, to, { myCredits: 1000 });
		const [offer] = (await listGameOffers(to.steamId)).items;
		expect(offer?.get).toContain("$9.00");
		expect(offer?.get).toContain("after 10% tax");
	} finally {
		await TradeTaxSettingsModel.deleteMany({});
	}
});

test("sent, answered and lapsed offers are not listed", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	const declined = await offerTo(from, to);
	const lapsed = await offerTo(from, to);
	const open = await offerTo(from, to);
	await declineOffer(to, declined.id);
	await TradeOfferModel.updateOne(
		{ _id: lapsed.id },
		{ $set: { expiresAt: new Date(Date.now() - 1000) } }
	);

	const ids = (await listGameOffers(to.steamId)).items.map((o) => o.id);
	expect(ids).toEqual([open.id]);
	expect(await listGameOffers(from.steamId)).toEqual({
		items: [],
		more: false,
	});
	// A player whose account the website does not know yet.
	expect(await listGameOffers("76561198000000999")).toEqual({
		items: [],
		more: false,
	});
});

test("a long list is cut and says that there are more", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	const { id } = await offerTo(from, to);
	const first = await TradeOfferModel.findById(id).lean();
	if (!first) {
		throw new Error("the offer is gone");
	}
	const { _id, ...rest } = first;
	await TradeOfferModel.insertMany(
		Array.from({ length: GAME_OFFERS_MAX }, () => rest)
	);
	const { items, more } = await listGameOffers(to.steamId);
	expect(items).toHaveLength(GAME_OFFERS_MAX);
	expect(more).toBe(true);
});

test("only for a player who is on the calling server, and an official one", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	await offerTo(from, to);
	const elsewhere = await serverWith(from);
	expect((await list(elsewhere, to)).status).toBe(403);
	const community = await serverWith(to, { trust: "community" });
	expect((await list(community, to)).status).toBe(403);
});
