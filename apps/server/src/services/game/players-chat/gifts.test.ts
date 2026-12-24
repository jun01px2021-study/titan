// The gifts menu (#1934): the list of every kind, opening each one exactly
// once however often the request comes, and the presence and value rules.
import { beforeAll, beforeEach, expect, test } from "bun:test";

import {
	StoreItemModel,
	TRADE_TAX_SETTINGS_KEY,
	TradeOfferModel,
	TradeTaxSettingsModel,
} from "@hype/db";
import { credit, getBalances } from "@hype/db/lib/wallet";
import type {
	GameGift,
	GameGiftOpenResult,
	GameGiftsResponse,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { sendGift } from "../../birthday-gifts/send";
import {
	at,
	ban,
	birthdayPair,
	give,
	inventoryOf,
	makeItem,
	makePlayer,
	type TestPlayer,
} from "../../birthday-gifts/test-helpers";
import { getOrCreateSecret } from "../../market/trade-partner";
import { sendOffer } from "../../market/trades";
import { finalMatch } from "../../secret-santa/matching";
import {
	dec,
	inCycleOrder,
	matchedEvent,
	inventoryOf as santaInventoryOf,
} from "../../secret-santa/test-helpers";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { listGameGifts, openGameGift } from "./gifts";
import { getJson, resetPlayersChat } from "./testing";

let app: App;

beforeAll(async () => {
	app = await setupGameTests([
		"BirthdayGift",
		"InventoryItem",
		"SecretSantaEntry",
		"SecretSantaParcel",
		"TradeOffer",
	]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
});

async function serverWith(...players: TestPlayer[]): Promise<SimServer> {
	const sim = await createSimServer(app);
	for (const player of players) {
		sim.connect(player.steamId, player.name);
	}
	await sim.heartbeat();
	await sim.flush();
	return sim;
}

const list = (sim: SimServer, player: TestPlayer) =>
	getJson<GameGiftsResponse>(sim, `/players/${player.steamId}/gifts`);

async function open(
	sim: SimServer,
	player: TestPlayer,
	{ id, kind }: Pick<GameGift, "id" | "kind">
) {
	const res = await sim.request(
		"POST",
		`/players/${player.steamId}/gifts/open`,
		{ id, kind }
	);
	return {
		body: (await res.json()) as GameGiftOpenResult,
		status: res.status,
	};
}

const itemName = async (id: unknown): Promise<string> =>
	(await StoreItemModel.findById(id).lean())?.name ?? "";

/** An offer of `from`, asking for `wanted` credits (0: a gift). */
async function offerTo(from: TestPlayer, to: TestPlayer, wanted = 0) {
	const itemId = await makeItem();
	const sent = await sendOffer(from, {
		message: "for you",
		myCredits: 0,
		myGems: 0,
		myItems: await give(from, itemId),
		partner: to.userId,
		secret: await getOrCreateSecret(to.userId),
		theirCredits: wanted,
		theirGems: 0,
		theirItems: [],
	});
	return { id: String(sent.id), name: await itemName(itemId) };
}

test("a birthday present opens once and shows what was in it", async () => {
	const now = at(6, 15);
	const { receiver, sender } = await birthdayPair(now);
	const itemId = await makeItem();
	const items = await give(sender, itemId);
	const sent = await sendGift(
		sender,
		{ items, note: "Happy birthday!", to: receiver.steamId, wrap: "party" },
		now
	);
	const sim = await serverWith(receiver, sender);

	const waiting = await list(sim, receiver);
	expect(waiting.status).toBe(200);
	expect(waiting.body.items).toEqual([
		{
			from: expect.any(String),
			id: sent.id,
			kind: "birthday",
			label: "Birthday present",
		},
	]);
	const gift = waiting.body.items[0] as GameGift;

	// Somebody else's present is not there for the sender.
	expect((await open(sim, sender, gift)).body.status).toBe("gone");

	const first = await open(sim, receiver, gift);
	expect(first.body).toMatchObject({
		contents: await itemName(itemId),
		note: "Happy birthday!",
		status: "opened",
	});
	const again = await open(sim, receiver, gift);
	expect(again.body).toMatchObject({
		contents: first.body.contents,
		status: "already",
	});
	expect(await inventoryOf(receiver)).toEqual(items);
	expect((await list(sim, receiver)).body.items).toEqual([]);
});

test("a present in the inventory is unwrapped once", async () => {
	const [giver, owner] = await Promise.all([
		makePlayer({ name: "Giver" }),
		makePlayer(),
	]);
	const itemId = await makeItem();
	const [id] = (await give(owner, itemId, 1, {
		wrap: { at: new Date(), by: giver.userId },
	})) as [string];
	// Their own wrapping is a present to send, not one that waits.
	await give(owner, await makeItem(), 1, {
		wrap: { at: new Date(), by: owner.userId },
	});
	const sim = await serverWith(owner);

	const { items } = (await list(sim, owner)).body;
	expect(items).toMatchObject([
		{ id, kind: "wrap", label: "A Carefully Wrapped Gift" },
	]);
	const gift = items[0] as GameGift;
	const results = await Promise.all([
		open(sim, owner, gift),
		open(sim, owner, gift),
	]);
	expect(
		results.filter((result) => result.body.status === "opened")
	).toHaveLength(1);
	expect((await open(sim, owner, gift)).body).toMatchObject({
		contents: await itemName(itemId),
		status: "already",
	});
	expect(await inventoryOf(owner)).toHaveLength(2);
});

test("only an offer that asks for nothing back is a gift", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	// An offer can only ask for money the other player has.
	await credit(to.userId, "credits", 500, { reason: "trade.receive" });
	const gift = await offerTo(from, to);
	const trade = await offerTo(from, to, 500);
	const sim = await serverWith(to);

	expect((await list(sim, to)).body.items).toMatchObject([
		{ id: gift.id, kind: "offer", label: `Gift: ${gift.name}` },
	]);
	expect((await open(sim, to, { id: trade.id, kind: "offer" })).body).toEqual({
		contents: "",
		from: "",
		message: "This gift is not waiting for you any more.",
		note: "",
		status: "gone",
	});
	expect((await TradeOfferModel.findById(trade.id).lean())?.status).toBe(
		"pending"
	);

	const pick = { id: gift.id, kind: "offer" } as const;
	expect((await open(sim, to, pick)).body).toMatchObject({
		contents: gift.name,
		note: "for you",
		status: "opened",
	});
	expect((await open(sim, to, pick)).body.status).toBe("already");
	expect(await inventoryOf(to)).toHaveLength(1);
});

test("a gift with credits shows what is left after the trade tax", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	await credit(from.userId, "credits", 1000, { reason: "test" });
	await TradeTaxSettingsModel.create({
		key: TRADE_TAX_SETTINGS_KEY,
		percent: 10,
	});
	try {
		const sent = await sendOffer(from, {
			message: "",
			myCredits: 1000,
			myGems: 0,
			myItems: [],
			partner: to.userId,
			secret: await getOrCreateSecret(to.userId),
			theirCredits: 0,
			theirGems: 0,
			theirItems: [],
		});
		const sim = await serverWith(to);
		const [gift] = (await list(sim, to)).body.items;
		expect(gift?.label).toContain("$9.00");
		expect(gift?.label).toContain("after 10% tax");
		const pick = { id: String(sent.id), kind: "offer" } as const;
		expect((await open(sim, to, pick)).body.contents).toContain("$9.00");
		expect((await getBalances(to.userId))?.credits).toBe(900);
	} finally {
		await TradeTaxSettingsModel.deleteMany({});
	}
});

test("the Secret Santa parcel shows from opening day and opens once", async () => {
	const { event, players } = await matchedEvent(3);
	const [, second] = await inCycleOrder(players);
	const player = second as NonNullable<typeof second>;
	await finalMatch(event._id, dec(24, 23));
	expect(await listGameGifts(player.steamId, dec(24, 23, 30))).toEqual([]);

	const [parcel] = await listGameGifts(player.steamId, dec(25));
	expect(parcel).toMatchObject({ from: "Your Secret Santa", kind: "santa" });
	const pick = { id: parcel?.id ?? "", kind: "santa" } as const;
	const opened = await openGameGift(player.steamId, pick, dec(25));
	expect(opened.status).toBe("opened");
	expect(opened.contents).not.toBe("");
	const held = await santaInventoryOf(player);
	const again = await openGameGift(player.steamId, pick, dec(25));
	expect(again).toMatchObject({
		contents: opened.contents,
		status: "already",
	});
	expect(await santaInventoryOf(player)).toEqual(held);
});

test("a banned player, a player elsewhere and an unknown gift get nothing", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	const gift = await offerTo(from, to);
	const sim = await serverWith(to);
	const pick = { id: gift.id, kind: "offer" } as const;

	const other = await createSimServer(app);
	expect((await list(other, to)).status).toBe(403);
	expect((await open(other, to, pick)).status).toBe(403);
	expect(
		(await open(sim, to, { id: "0".repeat(24), kind: "wrap" })).body.status
	).toBe("gone");

	await ban(to);
	expect((await open(sim, to, pick)).body.status).toBe("banned");
	expect(await inventoryOf(to)).toEqual([]);
});

test("a server without the value capability opens nothing", async () => {
	const [from, to] = await Promise.all([makePlayer(), makePlayer()]);
	const gift = await offerTo(from, to);
	const sim = await createSimServer(app, { trust: "community" });
	sim.connect(to.steamId, to.name);
	await sim.heartbeat();
	await sim.flush();
	const { status } = await open(sim, to, { id: gift.id, kind: "offer" });
	expect(status).toBe(403);
	expect(await inventoryOf(to)).toEqual([]);
});
