// The withdrawal requirements (#1695) on orders that exist: checked again when
// the bot takes one and right before it makes the offer. Whatever stopped
// being true, no metal leaves and the order waits for staff.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	BanModel,
	ExchangeOrderModel,
	KeyPaymentModel,
	mongoose,
	ProfileModel,
	ServerPlaytimeModel,
	SteamBanCheckModel,
	StockModel,
	TradeBanModel,
	TradeRatingModel,
	WithdrawalSettingsModel,
} from "@hype/db";

import { withdrawGems } from "../commerce/exchange";
import { setSteamBanReader } from "../commerce/steam-bans";
import { makeUser, profileOf, setupTestDb } from "../commerce/test-helpers";
import { cleanSteamAnswer } from "../commerce/testing/open-withdrawals";
import {
	giveTestTradeBan,
	rateTestPlayer,
} from "../commerce/testing/trade-standing";
import {
	PAYOUTS_NOT_BEFORE,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";
import { claimPayout, payoutReady, releasePayout } from "./payouts";
import {
	adminListPayouts,
	approvePayout,
	countPayoutsWaitingForSteam,
	PAYOUT_LINE_MAX_MS,
	payoutLineStuckSince,
	STEAM_WAIT_MAX_MS,
} from "./payouts-admin";

setupTestDb("payouts-requirements");

const ID_BASE = 76_561_197_960_265_728n;
const DAY_MS = 86_400_000;
/** The bot may send, and it is not before the orders were made. */
const NOW = new Date(
	Math.max(Date.now(), PAYOUTS_NOT_BEFORE.getTime()) + 60_000
);
const config: TradebotConfig = {
	...tradebotConfigFromEnv({}),
	enabled: true,
	payouts: { dailyRefined: 200, enabled: true, maxRefined: 50 },
};
const staff = {
	id: String(new mongoose.Types.ObjectId()),
	name: "Staff",
	steamId: "76561198000000009",
};

/** Answers Steam gives instead of "no ban", by SteamID64. */
const steam = new Map<string, unknown>();
beforeAll(() =>
	setSteamBanReader((steamId) => {
		const answer = steam.get(steamId) ?? cleanSteamAnswer(steamId);
		return answer instanceof Error
			? Promise.reject(answer)
			: Promise.resolve(answer);
	})
);
afterAll(() => setSteamBanReader(null));

beforeEach(async () => {
	steam.clear();
	await Promise.all(
		[
			BanModel,
			ExchangeOrderModel,
			ServerPlaytimeModel,
			SteamBanCheckModel,
			StockModel,
			TradeBanModel,
			TradeRatingModel,
			WithdrawalSettingsModel,
		].map((m) => m.collection.deleteMany({}))
	);
	await StockModel.create({ priceCents: 4, quantity: 1000, type: "refined" });
});

/** A player who meets every default requirement, and their approved order. */
async function approved(refined = 10) {
	const userId = await makeUser(
		{ gems: 100_000 },
		{ joinedAt: new Date(Date.now() - 20 * DAY_MS), score: 25_000 }
	);
	const steamId = (await profileOf(userId))?.steamId ?? "";
	const account = BigInt(steamId) - ID_BASE;
	await ProfileModel.updateOne(
		{ userId },
		{
			$set: {
				tradeUrl: `https://steamcommunity.com/tradeoffer/new/?partner=${account}&token=abcdEFGH`,
			},
		}
	);
	await ServerPlaytimeModel.create({ steamId, total: 36_000 });
	const { order } = await withdrawGems(userId, refined, crypto.randomUUID());
	await approvePayout(order.id, staff, config, NOW);
	return { id: order.id, steamId, userId };
}
type Order = Awaited<ReturnType<typeof approved>>;

const orderOf = (id: string) => ExchangeOrderModel.findById(id).lean();

/** Steam is asked again: the stored answer is older than a minute. */
const steamSays = async (steamId: string, answer: unknown) => {
	steam.set(steamId, answer);
	await SteamBanCheckModel.updateOne(
		{ steamId },
		{ $set: { checkedAt: new Date(Date.now() - 61_000) } }
	);
};

const changes: [name: string, change: (o: Order) => Promise<unknown>][] = [
	[
		"the level",
		({ userId }) =>
			ProfileModel.updateOne({ userId }, { $set: { score: 24_999 } }),
	],
	[
		"the time played",
		({ steamId }) =>
			ServerPlaytimeModel.updateOne({ steamId }, { $set: { total: 35_999 } }),
	],
	[
		"the account age",
		({ userId }) =>
			ProfileModel.updateOne(
				{ userId },
				{ $set: { joinedAt: new Date(NOW.getTime() - 13 * DAY_MS) } }
			),
	],
	[
		"a titan ban",
		({ steamId }) =>
			BanModel.create({ permanent: true, reason: "test", steamId }),
	],
	[
		"a trade ban on titan",
		({ steamId, userId }) => giveTestTradeBan(userId, steamId),
	],
	[
		"a reputation below zero",
		({ userId }) => rateTestPlayer(userId, 1, "negative"),
	],
	[
		"a Steam trade ban",
		({ steamId }) =>
			steamSays(steamId, {
				players: [
					{ CommunityBanned: false, EconomyBan: "banned", SteamId: steamId },
				],
			}),
	],
	[
		"gems of the order that cannot be withdrawn",
		({ id }) =>
			ExchangeOrderModel.updateOne(
				{ _id: id },
				{ $set: { gemsWithdrawable: 9999 } }
			),
	],
	[
		"an order that does not say where its gems came from",
		({ id }) =>
			ExchangeOrderModel.updateOne(
				{ _id: id },
				{ $unset: { gemsWithdrawable: 1 } }
			),
	],
	[
		"gems bought from the bot shortly before the order",
		({ userId }) =>
			KeyPaymentModel.collection.insertOne({
				createdAt: new Date(Date.now() - DAY_MS),
				orderId: new mongoose.Types.ObjectId(),
				product: "gems",
				tradeOfferId: crypto.randomUUID(),
				userId,
			}),
	],
	[
		"a lower daily limit",
		() =>
			WithdrawalSettingsModel.create({
				dailyMax: 9,
				dailyPerLevel: 1,
				dailyRefined: 10,
				key: "withdrawals",
				minAccountDays: 14,
				minLevel: 25,
				minPlayHours: 10,
			}),
	],
];

describe("when the bot takes a withdrawal", () => {
	test("a player who still meets them all gets it", async () => {
		const o = await approved();
		expect(await claimPayout(config, NOW)).toMatchObject({
			orderId: o.id,
			refined: 10,
		});
		expect(await payoutReady(o.id, config, NOW)).toEqual({ ready: true });
	});

	for (const [name, change] of changes) {
		test(`${name}: it goes to staff, nothing is sent or given back`, async () => {
			const o = await approved();
			await change(o);
			expect(await claimPayout(config, NOW)).toBeNull();
			const order = await orderOf(o.id);
			expect(order).toMatchObject({
				payout: { reason: "REQUIREMENTS", state: "review" },
				status: "pending",
			});
			expect(order?.payout?.claimedAt).toBeUndefined();
			expect((await profileOf(o.userId))?.gems).toBe(90_000);
			expect((await StockModel.findOne().lean())?.quantity).toBe(990);
		});
	}

	test("no answer from Steam: it keeps its place and goes out once Steam answers", async () => {
		const o = await approved();
		await steamSays(o.steamId, new Error("down"));
		for (const _ of [1, 2, 3]) {
			// biome-ignore lint/performance/noAwaitInLoops: the bot asks again and again
			expect(await claimPayout(config, NOW)).toBeNull();
		}
		expect((await orderOf(o.id))?.payout).toMatchObject({ state: "approved" });
		expect((await orderOf(o.id))?.payout?.claimedAt).toBeUndefined();
		steam.clear();
		expect((await claimPayout(config, NOW))?.orderId).toBe(o.id);
	});

	describe("staff hear about it when Steam has not answered for long", () => {
		const MIN = 60_000;
		const later = (ms: number) => new Date(NOW.getTime() + ms);
		const waiting = (ms: number, c = config) =>
			countPayoutsWaitingForSteam(c, later(ms));
		const sinceOf = async (o: Order) =>
			(await orderOf(o.id))?.payout?.steamWaitSince;
		const listed = async (ms: number) =>
			(await adminListPayouts(config, later(ms), staff.id)).items[0]
				?.steamWaitSince;
		/** The bot asks at each of these minutes, and Steam does not answer. */
		const triesAt = async (o: Order, minutes: number[]) => {
			await steamSays(o.steamId, new Error("down"));
			for (const minute of minutes) {
				// biome-ignore lint/performance/noAwaitInLoops: one question after the other
				expect(await claimPayout(config, later(minute * MIN))).toBeNull();
			}
		};

		test("counted from the first try, while the bot keeps asking", async () => {
			const o = await approved();
			await triesAt(o, [0, 9, 18, 27]);
			expect(await sinceOf(o)).toEqual(NOW);
			expect(await listed(28 * MIN)).toBe(NOW.toISOString());
			expect(await waiting(STEAM_WAIT_MAX_MS - 1)).toBe(0);
			expect(await waiting(STEAM_WAIT_MAX_MS)).toBe(1);
			// Switched off, the bot does not ask: nobody has to look.
			expect(
				await waiting(STEAM_WAIT_MAX_MS, { ...config, enabled: false })
			).toBe(0);
		});

		test("not when the bot stopped asking, and the wait starts again after it", async () => {
			const o = await approved();
			await triesAt(o, [0, 1]);
			expect(await waiting(STEAM_WAIT_MAX_MS)).toBe(0);
			expect(await listed(STEAM_WAIT_MAX_MS)).toBeNull();
			await triesAt(o, [120]);
			expect(await sinceOf(o)).toEqual(later(120 * MIN));
			expect(await waiting(121 * MIN)).toBe(0);
		});

		test("not when Steam answers and the day has no room", async () => {
			const o = await approved();
			await triesAt(o, [0]);
			steam.clear();
			const full = {
				...config,
				payouts: { ...config.payouts, dailyRefined: 5 },
			};
			expect(await claimPayout(full, later(MIN))).toBeNull();
			expect((await orderOf(o.id))?.payout).not.toHaveProperty(
				"steamWaitSince"
			);
			expect((await orderOf(o.id))?.payout).not.toHaveProperty(
				"steamWaitTriedAt"
			);
			await triesAt(o, [2]);
			expect(await sinceOf(o)).toEqual(later(2 * MIN));
			steam.clear();
			expect((await claimPayout(config, later(3 * MIN)))?.orderId).toBe(o.id);
			expect(await sinceOf(o)).toBeUndefined();
		});

		test("not when Steam answers while another one is being sent", async () => {
			const first = await approved();
			expect((await claimPayout(config, NOW))?.orderId).toBe(first.id);
			const second = await approved();
			await triesAt(second, [0]);
			expect(await sinceOf(second)).toEqual(NOW);
			steam.clear();
			await expect(claimPayout(config, later(MIN))).rejects.toMatchObject({
				code: "PAYOUT_BUSY",
			});
			expect((await orderOf(second.id))?.payout?.state).toBe("approved");
			expect(await sinceOf(second)).toBeUndefined();
		});
	});

	describe("staff hear about it when the bot takes none for an hour", () => {
		const later = (ms: number) => new Date(NOW.getTime() + ms);
		const since = (ms = PAYOUT_LINE_MAX_MS, c = config) =>
			payoutLineStuckSince(c, later(ms));

		test("an approved one waits and the bot never asks", async () => {
			expect(await since()).toBeNull();
			await approved();
			expect(await since(PAYOUT_LINE_MAX_MS - 1)).toBeNull();
			expect(await since()).toEqual(NOW);
			expect(
				await since(PAYOUT_LINE_MAX_MS, { ...config, enabled: false })
			).toBeNull();
		});

		test("the bot asked about Steam once and stopped", async () => {
			const o = await approved();
			await steamSays(o.steamId, new Error("down"));
			const last = PAYOUT_LINE_MAX_MS - 60_000;
			expect(await claimPayout(config, later(last))).toBeNull();
			// Still a wait for Steam, which has its own message.
			expect(await since()).toBeNull();
			expect(await since(2 * PAYOUT_LINE_MAX_MS)).toEqual(NOW);
		});

		test("not while one is on its way, nor when the day has no room", async () => {
			const first = await approved();
			expect((await claimPayout(config, NOW))?.orderId).toBe(first.id);
			await approved();
			expect(await since()).toBeNull();
			await ExchangeOrderModel.updateOne(
				{ _id: first.id },
				{ $set: { "payout.state": "sent" } }
			);
			expect(await since()).toEqual(NOW);
			const full = {
				...config,
				payouts: { ...config.payouts, dailyRefined: 15 },
			};
			expect(await since(PAYOUT_LINE_MAX_MS, full)).toBeNull();
		});
	});

	test("no answer from Steam and a missing level: it goes to staff", async () => {
		const o = await approved();
		await steamSays(o.steamId, new Error("down"));
		await ProfileModel.updateOne({ userId: o.userId }, { $set: { score: 0 } });
		expect(await claimPayout(config, NOW)).toBeNull();
		expect((await orderOf(o.id))?.payout).toMatchObject({
			reason: "REQUIREMENTS",
			state: "review",
		});
	});

	test("the next order in line is not held up, and staff can hand it over again", async () => {
		const first = await approved();
		const second = await approved();
		await ProfileModel.updateOne(
			{ userId: first.userId },
			{ $set: { score: 0 } }
		);
		expect(await claimPayout(config, NOW)).toBeNull();
		expect((await claimPayout(config, NOW))?.orderId).toBe(second.id);
		await ProfileModel.updateOne(
			{ userId: first.userId },
			{ $set: { score: 25_000 } }
		);
		expect(await approvePayout(first.id, staff, config, NOW)).toEqual({
			approved: true,
		});
	});
});

const noAnswer: (typeof changes)[number] = [
	"no answer from Steam",
	({ steamId }) => steamSays(steamId, new Error("down")),
];

describe("right before the offer", () => {
	for (const [name, change] of [...changes, noAnswer]) {
		test(`${name}: not ready, and the answer changes nothing`, async () => {
			const o = await approved();
			await claimPayout(config, NOW);
			await change(o);
			// Read after the change: two of them edit the order itself.
			const before = await orderOf(o.id);
			expect(await payoutReady(o.id, config, NOW)).toEqual({ ready: false });
			expect(await orderOf(o.id)).toEqual(before);
			// The bot gives it back; staff decide.
			expect(
				await releasePayout({ orderId: o.id, reason: "NOT_PREPARED" }, NOW)
			).toEqual({ state: "review" });
			expect((await orderOf(o.id))?.status).toBe("pending");
		});
	}

	test("a later order of the same player does not stop the earlier one", async () => {
		const o = await approved(6);
		await claimPayout(config, NOW);
		await withdrawGems(o.userId, 4, crypto.randomUUID());
		expect(await payoutReady(o.id, config, NOW)).toEqual({ ready: true });
	});
});

describe("the staff list", () => {
	test("names what is missing on open orders only, without asking Steam", async () => {
		const o = await approved();
		const fine = await approved();
		const longAgo = new Date(NOW.getTime() - 30 * DAY_MS);
		await ProfileModel.updateOne({ userId: o.userId }, { $set: { score: 0 } });
		await SteamBanCheckModel.updateOne(
			{ steamId: o.steamId },
			{ $set: { banned: true, checkedAt: longAgo } }
		);
		const rowOf = async (id: string) => {
			const { items } = await adminListPayouts(config, NOW, staff.id);
			return items.find((i) => i.id === id);
		};
		const missingOf = async (id: string) =>
			(await rowOf(id))?.missing.map((r) => r.key);
		steam.set(o.steamId, new Error("asked"));
		// The limit is counted at the player's level: below the minimum it is the
		// lowest one, and this order still fits.
		expect(await missingOf(o.id)).toEqual(["level", "steamBan"]);
		expect((await rowOf(o.id))?.steamCheckedAt).toBe(longAgo.toISOString());
		expect(await missingOf(fine.id)).toEqual([]);
		// Never asked: shown as not checked, not as fine.
		await SteamBanCheckModel.deleteOne({ steamId: fine.steamId });
		const unasked = await rowOf(fine.id);
		expect(unasked?.missing).toMatchObject([
			{ key: "steamBan", state: "unknown" },
		]);
		expect(unasked?.steamCheckedAt).toBeNull();
		await ExchangeOrderModel.updateOne(
			{ _id: o.id },
			{ $set: { status: "delivered" } }
		);
		expect(await rowOf(o.id)).toMatchObject({
			missing: [],
			steamCheckedAt: null,
		});
	});
});
