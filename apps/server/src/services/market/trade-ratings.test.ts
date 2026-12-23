// Trade ratings (#1695): only a finished trade in which both sides gave
// something, once per side, one rating a month from the same player, less from
// a new account, and what a removal by staff leaves behind.
// Requires the local replica set: bun test apps/server/src/services/market
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { TradeRatingValue } from "@hype/contracts/trade-reputation-limits";
import {
	mongoose,
	NotificationModel,
	ProfileModel,
	ServerLogModel,
	TradeBanModel,
	TradeOfferModel,
	TradeRatingModel,
} from "@hype/db";

import { giveTradeBan } from "../admin/trade-bans";
import { giveTestTradeBan } from "../commerce/testing/trade-standing";
import type { Actor } from "./common";
import { makeTrader, offerInput, setupMarketDatabase } from "./market.fixtures";
import { getOrCreateSecret } from "./trade-partner";
import { rateTrade, removeTradeRating } from "./trade-ratings";
import { playerReputation, readReputations } from "./trade-reputation";
import { getOffer } from "./trade-views";
import { acceptOffer, sendOffer } from "./trades";

setupMarketDatabase();

const DAY = 86_400_000;
/** Mid-month, so a few days later is the same month. */
const NOW = new Date("2026-12-10T12:00:00Z");
const NEXT_MONTH = new Date("2027-01-05T12:00:00Z");
const REMOVED = /removed the positive trade rating/;
const staff = {
	id: new mongoose.Types.ObjectId(),
	name: "Staff",
	role: "admin" as const,
	steamId: "76561198000000999",
};

let alice: Actor;
let bob: Actor;

/** A trader whose account is a year old. */
async function oldTrader(name: string): Promise<Actor> {
	const trader = await makeTrader(name, { credits: 100_000, gems: 1000 });
	await joined(trader, new Date(NOW.getTime() - 365 * DAY));
	return trader;
}

const joined = (trader: Actor, joinedAt: Date) =>
	ProfileModel.updateOne({ userId: trader.userId }, { $set: { joinedAt } });

/** A finished trade between two players: credits for credits. */
async function finished(
	from: Actor,
	to: Actor,
	over: Parameters<typeof offerInput>[2] = { myCredits: 1, theirCredits: 1 },
	endedAt = NOW
): Promise<string> {
	const { id } = await sendOffer(
		from,
		offerInput(to, await getOrCreateSecret(to.userId), over)
	);
	await acceptOffer(to, id);
	await TradeOfferModel.updateOne({ _id: id }, { $set: { endedAt } });
	return id;
}

const rate = (
	who: Actor,
	id: string,
	value: TradeRatingValue = "positive",
	now = NOW
) => rateTrade(who, id, { comment: `${value} trade`, value }, now);

const scoreOf = async (who: Actor) =>
	(await readReputations([who.steamId ?? ""])).players[who.steamId ?? ""];

beforeAll(async () => {
	await TradeRatingModel.init();
});

beforeEach(async () => {
	alice = await oldTrader("alice");
	bob = await oldTrader("bob");
});

describe("what can be rated", () => {
	test("both sides rate a finished trade, once each", async () => {
		const id = await finished(alice, bob);
		await rate(alice, id);
		await rate(bob, id, "negative");
		await expect(rate(alice, id, "negative")).rejects.toMatchObject({
			code: "ALREADY_RATED",
			status: 409,
		});
		expect(await scoreOf(bob)).toEqual({
			negative: 0,
			neutral: 0,
			positive: 1,
			score: 1,
			trades: 1,
		});
		expect(await scoreOf(alice)).toMatchObject({ negative: 1, score: -1 });
		const note = await NotificationModel.findOne({
			recipientId: bob.userId,
			type: "trade.rated",
		}).lean();
		expect(note).not.toBeNull();
	});

	test("two ratings of one trade at the same time leave one", async () => {
		const id = await finished(alice, bob);
		const tries = await Promise.allSettled([rate(alice, id), rate(alice, id)]);
		expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
		expect(await scoreOf(bob)).toMatchObject({ positive: 1, score: 1 });
	});

	test("not a trade that gave one side nothing, nor an open one", async () => {
		const gift = await finished(alice, bob, { myCredits: 1 });
		const { id: open } = await sendOffer(
			alice,
			offerInput(bob, await getOrCreateSecret(bob.userId), {
				myCredits: 1,
				theirCredits: 1,
			})
		);
		for (const id of [gift, open]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expect(rate(alice, id)).rejects.toMatchObject({
				code: "NOT_RATABLE",
				status: 409,
			});
		}
		expect((await getOffer(alice.userId, gift)).canRate).toBeUndefined();
	});

	test("not the trade of others, and not after 30 days", async () => {
		const carol = await oldTrader("carol");
		const id = await finished(alice, bob);
		await expect(rate(carol, id)).rejects.toMatchObject({ status: 404 });
		const late = new Date(NOW.getTime() + 31 * DAY);
		await expect(rate(alice, id, "positive", late)).rejects.toMatchObject({
			code: "RATING_CLOSED",
			status: 409,
		});
	});

	test("not by a player with a trade ban", async () => {
		const id = await finished(alice, bob);
		await giveTradeBan(
			staff,
			{
				id: String(alice.userId),
				name: alice.name,
				steamId: alice.steamId ?? "",
			},
			{ days: 7, reason: "Scamming" },
			NOW
		);
		await expect(rate(alice, id)).rejects.toMatchObject({
			code: "TRADE_BANNED",
			status: 403,
		});
	});

	test("the trade says if the viewer can rate it, then what they gave", async () => {
		const id = await finished(alice, bob, undefined, new Date());
		expect((await getOffer(alice.userId, id)).canRate).toBe(true);
		await rate(alice, id, "neutral", new Date());
		const mine = await getOffer(alice.userId, id);
		expect(mine.canRate).toBeUndefined();
		expect(mine.myRating).toEqual({
			comment: "neutral trade",
			value: "neutral",
		});
		const theirs = await getOffer(bob.userId, id);
		expect(theirs.canRate).toBe(true);
		expect(theirs.myRating).toBeUndefined();
	});
});

describe("the score", () => {
	test("the newest rating of a month counts, and a new month adds one", async () => {
		await rate(alice, await finished(alice, bob));
		await rate(alice, await finished(alice, bob));
		expect(await scoreOf(bob)).toMatchObject({
			positive: 1,
			score: 1,
			trades: 2,
		});
		await rate(alice, await finished(alice, bob), "negative");
		expect(await scoreOf(bob)).toMatchObject({
			negative: 1,
			positive: 0,
			score: -1,
		});
		await rate(
			alice,
			await finished(alice, bob, undefined, NEXT_MONTH),
			"positive",
			NEXT_MONTH
		);
		expect(await scoreOf(bob)).toMatchObject({
			negative: 1,
			positive: 1,
			score: 0,
		});
	});

	test("a rating of a new account counts a quarter", async () => {
		const fresh = await Promise.all(
			["new1", "new2", "new3", "new4"].map(oldTrader)
		);
		for (const [i, trader] of fresh.entries()) {
			// biome-ignore-start lint/performance/noAwaitInLoops: the score after each one
			await joined(trader, new Date(NOW.getTime() - 29 * DAY));
			await rate(trader, await finished(trader, bob));
			expect(await scoreOf(bob)).toMatchObject({
				positive: i + 1,
				score: i === 3 ? 1 : 0,
			});
			// biome-ignore-end lint/performance/noAwaitInLoops: the score after each one
		}
	});

	test("staff remove a rating, and the one before it counts again", async () => {
		await rate(alice, await finished(alice, bob), "negative");
		const later = new Date(NOW.getTime() + DAY);
		await rate(alice, await finished(alice, bob), "positive", later);
		const { items } = await playerReputation(bob.steamId ?? "", null);
		expect(items.map((r) => [r.value, r.counted])).toEqual([
			["positive", true],
			["negative", false],
		]);
		const id = items[0]?.id ?? "";
		await removeTradeRating(staff, id, "Agreed with the player");
		expect(await scoreOf(bob)).toMatchObject({
			negative: 1,
			positive: 0,
			score: -1,
		});
		const left = await playerReputation(bob.steamId ?? "", null);
		expect(left.items.map((r) => r.value)).toEqual(["negative"]);
		await expect(removeTradeRating(staff, id, "again")).rejects.toMatchObject({
			code: "RATING_NOT_FOUND",
			status: 404,
		});
		expect(await ServerLogModel.exists({ message: REMOVED })).not.toBeNull();
	});

	test("a rating of a player with a trade ban counts again after it", async () => {
		await rate(alice, await finished(alice, bob));
		await giveTestTradeBan(
			new mongoose.Types.ObjectId(String(alice.userId)),
			alice.steamId ?? ""
		);
		expect(await scoreOf(bob)).toMatchObject({ positive: 0, score: 0 });
		await TradeBanModel.deleteMany({ userId: alice.userId });
		expect(await scoreOf(bob)).toMatchObject({ positive: 1, score: 1 });
	});

	test("a rater with a private inventory is named to the rated player and staff only", async () => {
		await rate(alice, await finished(alice, bob));
		await ProfileModel.updateOne(
			{ userId: alice.userId },
			{ $set: { "settings.privateInventory": true } }
		);
		const raterFor = async (who: Actor | null, role = "user") => {
			const viewer = who && { id: String(who.userId), name: who.name, role };
			const { items } = await playerReputation(bob.steamId ?? "", viewer);
			return items[0]?.rater;
		};
		const carol = await oldTrader("carol");
		const hidden = { avatar: "", name: "A player", steamId: "" };
		expect(await raterFor(null)).toEqual(hidden);
		expect(await raterFor(carol)).toEqual(hidden);
		const seen = { steamId: alice.steamId ?? "" };
		expect(await raterFor(bob)).toMatchObject(seen);
		expect(await raterFor(alice)).toMatchObject(seen);
		expect(await raterFor(carol, "mod")).toMatchObject(seen);
	});

	test("staff do not remove a rating about themselves", async () => {
		await rate(alice, await finished(alice, bob), "negative");
		const row = await TradeRatingModel.findOne({ ratedId: bob.userId });
		await expect(
			removeTradeRating(
				{ ...staff, id: new mongoose.Types.ObjectId(String(bob.userId)) },
				String(row?._id),
				"I do not like it"
			)
		).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
	});

	test("a private inventory hides the ratings, not the score", async () => {
		await rate(alice, await finished(alice, bob));
		await ProfileModel.updateOne(
			{ userId: bob.userId },
			{ $set: { "settings.privateInventory": true } }
		);
		const steamId = bob.steamId ?? "";
		const seen = await playerReputation(steamId, null);
		expect(seen).toMatchObject({
			items: [],
			private: true,
			reputation: { score: 1, trades: 1 },
		});
		const own = await playerReputation(steamId, {
			id: String(bob.userId),
			name: bob.name,
			role: "user",
		});
		expect(own.items).toHaveLength(1);
		expect(own).toMatchObject({ canRemove: false, canReport: true });
	});
});
