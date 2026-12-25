// The tax on player trades (#147) against a real database: whoever receives
// credits or gems pays it, once, on a ledger row of its own; items and a tax
// of 0% take nothing; and a percent the player did not see moves nothing.
import { describe, expect, test } from "bun:test";
import { ledgerRule } from "@hype/contracts/ledger";
import {
	InventoryItemModel,
	LedgerEntryModel,
	NotificationModel,
	ServerLogModel,
	TradeOfferModel,
} from "@hype/db";

import type { Actor, Id } from "./common";
import {
	balanceOf,
	codeOf,
	giveItem,
	makeItem,
	makeTrader,
	offerInput,
	setupMarketDatabase,
} from "./market.fixtures";
import { getOrCreateSecret } from "./trade-partner";
import { getTradeTaxSettings, saveTradeTaxSettings } from "./trade-tax";
import { acceptOffer, type SendOfferInput, sendOffer } from "./trades";

setupMarketDatabase();

const setTax = (percent: number) =>
	saveTradeTaxSettings(
		{ id: "0".repeat(24), name: "Admin", steamId: null },
		{ percent, reason: "test" }
	);

const failure = async (run: Promise<unknown>) => {
	const error = await run.then(
		() => null,
		(reason: unknown) => reason
	);
	return { code: codeOf(error), message: String((error as Error).message) };
};

const statusOf = async (id: Id) =>
	(await TradeOfferModel.findById(id).lean())?.status;

/** The tax rows of a player: [credits, gems] per ledger entry, summed. */
async function taxOf(actor: Actor) {
	const rows = await LedgerEntryModel.find({
		reason: "trade.tax",
		userId: actor.userId,
	}).lean<{ currency: string; delta: number }[]>();
	const sum = (currency: string) =>
		rows
			.filter((row) => row.currency === currency)
			.reduce((total, row) => total + row.delta, 0);
	return { credits: sum("credits"), gems: sum("gems"), rows: rows.length };
}

async function traders() {
	const alice = await makeTrader("alice", { credits: 5000, gems: 100 });
	const bob = await makeTrader("bob", { credits: 5000, gems: 100 });
	const secret = await getOrCreateSecret(bob.userId);
	const send = (over: Partial<SendOfferInput>) =>
		sendOffer(alice, offerInput(bob, secret, over));
	return { alice, bob, send };
}

describe("a taxed trade", () => {
	test("takes the tax from whoever receives, on its own row", async () => {
		const { alice, bob, send } = await traders();
		await setTax(5);
		const item = await makeItem();
		const his = await giveItem(bob, item._id);
		const offer = await send({
			myCredits: 1099,
			myGems: 50,
			theirItems: [String(his._id)],
		});
		await acceptOffer(bob, offer.id, 5);

		// 5% of $10.99 is 54.95 cents and of 50 gems 2.5: rounded down.
		expect(await balanceOf(alice)).toEqual({ credits: 3901, gems: 50 });
		expect(await balanceOf(bob)).toEqual({ credits: 6045, gems: 148 });
		expect(await taxOf(bob)).toEqual({ credits: -54, gems: -2, rows: 2 });
		expect(await taxOf(alice)).toEqual({ credits: 0, gems: 0, rows: 0 });
		// The rows of one trade share its reference.
		const refs = await LedgerEntryModel.distinct("refId", {
			reason: { $in: ["trade.give", "trade.receive", "trade.tax"] },
		});
		expect(refs.map(String)).toEqual([String(offer.id)]);
	});

	test("the sender pays on what the partner gives", async () => {
		const { alice, bob, send } = await traders();
		await setTax(10);
		const hers = await giveItem(alice, (await makeItem())._id);
		const offer = await send({
			myItems: [String(hers._id)],
			taxPercent: 10,
			theirCredits: 2000,
		});
		await acceptOffer(bob, offer.id, 10);
		expect(await balanceOf(alice)).toEqual({ credits: 6800, gems: 100 });
		expect(await balanceOf(bob)).toEqual({ credits: 3000, gems: 100 });
		expect(await taxOf(alice)).toEqual({ credits: -200, gems: 0, rows: 1 });
	});

	test("two accepts at once pay and tax once", async () => {
		const { bob, send } = await traders();
		await setTax(5);
		const offer = await send({ myCredits: 1000 });
		const results = await Promise.all([
			acceptOffer(bob, offer.id, 5),
			acceptOffer(bob, offer.id, 5),
		]);
		expect(results.map((r) => r.status)).toEqual(["accepted", "accepted"]);
		await acceptOffer(bob, offer.id, 5);
		expect((await balanceOf(bob)).credits).toBe(5950);
		expect(await taxOf(bob)).toEqual({ credits: -50, gems: 0, rows: 1 });
	});

	test("a sender without the credits: nothing moves and nothing is taxed", async () => {
		const { alice, bob, send } = await traders();
		await setTax(5);
		const offer = await send({ myCredits: 5000 });
		const carol = await makeTrader("carol");
		const spent = await sendOffer(
			alice,
			offerInput(carol, await getOrCreateSecret(carol.userId), {
				myCredits: 1000,
			})
		);
		await acceptOffer(carol, spent.id, 5);
		expect((await failure(acceptOffer(bob, offer.id, 5))).code).toBe(
			"TRADE_INVALID"
		);
		expect(await balanceOf(bob)).toEqual({ credits: 5000, gems: 100 });
		expect((await taxOf(bob)).rows).toBe(0);
		expect(await statusOf(offer.id)).toBe("invalid");
	});
});

describe("no tax", () => {
	test("until staff set one", async () => {
		expect(await getTradeTaxSettings()).toEqual({
			percent: 0,
			updatedAt: null,
		});
		const { bob, send } = await traders();
		const offer = await send({ myCredits: 1000, myGems: 10 });
		await acceptOffer(bob, offer.id);
		expect(await balanceOf(bob)).toEqual({ credits: 6000, gems: 110 });
		expect((await taxOf(bob)).rows).toBe(0);
	});

	test("on items, whatever the percent and whatever the client saw", async () => {
		const { alice, bob, send } = await traders();
		await setTax(50);
		const hers = await giveItem(alice, (await makeItem())._id);
		const offer = await send({ myItems: [String(hers._id)] });
		await setTax(20);
		await acceptOffer(bob, offer.id);
		expect(
			await InventoryItemModel.countDocuments({ userId: bob.userId })
		).toBe(1);
		expect(await balanceOf(bob)).toEqual({ credits: 5000, gems: 100 });
		expect(await LedgerEntryModel.countDocuments({ reason: "trade.tax" })).toBe(
			0
		);
	});
});

describe("a percent the player did not see", () => {
	test("refuses the accept with the new numbers, then takes them", async () => {
		const { alice, bob, send } = await traders();
		await setTax(5);
		const offer = await send({ myCredits: 1000 });
		await setTax(10);
		const refused = await failure(acceptOffer(bob, offer.id, 5));
		expect(refused.code).toBe("TRADE_TAX_CHANGED");
		expect(refused.message).toContain("10%");
		expect(refused.message).toContain("you get $9.00 credits");
		expect(await balanceOf(alice)).toEqual({ credits: 5000, gems: 100 });
		expect(await balanceOf(bob)).toEqual({ credits: 5000, gems: 100 });
		expect(await statusOf(offer.id)).toBe("pending");

		// The page still shows 5%: refused again. With the new number it goes on.
		expect((await failure(acceptOffer(bob, offer.id, 5))).code).toBe(
			"TRADE_TAX_CHANGED"
		);
		await acceptOffer(bob, offer.id, 10);
		expect((await balanceOf(bob)).credits).toBe(5900);
	});

	test("an accept that names no percent never pays a tax unseen", async () => {
		const { bob, send } = await traders();
		await setTax(5);
		const offer = await send({ myCredits: 1000 });
		expect((await failure(acceptOffer(bob, offer.id))).code).toBe(
			"TRADE_TAX_CHANGED"
		);
		expect((await balanceOf(bob)).credits).toBe(5000);
	});

	test("ends an offer whose sender would get less than they asked", async () => {
		const { alice, bob, send } = await traders();
		const hers = await giveItem(alice, (await makeItem())._id);
		const offer = await send({
			myItems: [String(hers._id)],
			theirCredits: 1000,
		});
		await setTax(10);
		const refused = await failure(acceptOffer(bob, offer.id, 0));
		expect(refused.code).toBe("TRADE_TAX_CHANGED");
		expect(refused.message).toContain("this offer has ended");
		expect(await statusOf(offer.id)).toBe("invalid");
		expect(await balanceOf(alice)).toEqual({ credits: 5000, gems: 100 });
		const told = await NotificationModel.findOne({ recipientId: alice.userId })
			.sort({ _id: -1 })
			.lean();
		expect(told?.message).toContain("10%");
	});

	test("a lower tax keeps the sender's offer open", async () => {
		const { alice, bob, send } = await traders();
		await setTax(10);
		const offer = await send({ taxPercent: 10, theirCredits: 1000 });
		await setTax(0);
		expect((await failure(acceptOffer(bob, offer.id, 10))).message).toContain(
			"no trade tax now"
		);
		await acceptOffer(bob, offer.id, 0);
		expect((await balanceOf(alice)).credits).toBe(6000);
	});

	test("a sender who asks for credits must have seen it too", async () => {
		const { send } = await traders();
		await setTax(10);
		expect((await failure(send({ theirCredits: 1000 }))).code).toBe(
			"TRADE_TAX_CHANGED"
		);
		expect(await TradeOfferModel.countDocuments({})).toBe(0);
	});
});

test("a change is in the staff log with both numbers and the reason", async () => {
	await setTax(5);
	expect((await setTax(8)).percent).toBe(8);
	const log = await ServerLogModel.findOne({}).sort({ _id: -1 }).lean();
	expect(log?.message).toContain("(5% -> 8%): test");
});

test("the wallet history lists the tax under trades", () => {
	expect(ledgerRule("trade.tax")).toMatchObject({
		group: "trades",
		known: true,
	});
});
