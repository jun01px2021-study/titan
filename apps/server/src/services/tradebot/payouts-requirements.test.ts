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
	mongoose,
	ProfileModel,
	ServerPlaytimeModel,
	SteamBanCheckModel,
	StockModel,
	WithdrawalSettingsModel,
} from "@hype/db";

import { withdrawGems } from "../commerce/exchange";
import { setSteamBanReader } from "../commerce/steam-bans";
import { makeUser, profileOf, setupTestDb } from "../commerce/test-helpers";
import { cleanSteamAnswer } from "../commerce/testing/open-withdrawals";
import {
	PAYOUTS_NOT_BEFORE,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";
import { claimPayout, payoutReady, releasePayout } from "./payouts";
import { adminListPayouts, approvePayout } from "./payouts-admin";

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
		"a Steam trade ban",
		({ steamId }) =>
			steamSays(steamId, {
				players: [
					{ CommunityBanned: false, EconomyBan: "banned", SteamId: steamId },
				],
			}),
	],
	[
		"no answer from Steam",
		({ steamId }) => steamSays(steamId, new Error("down")),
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

describe("right before the offer", () => {
	for (const [name, change] of changes) {
		test(`${name}: not ready, and the answer changes nothing`, async () => {
			const o = await approved();
			await claimPayout(config, NOW);
			const before = await orderOf(o.id);
			await change(o);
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
		await ProfileModel.updateOne({ userId: o.userId }, { $set: { score: 0 } });
		await SteamBanCheckModel.updateOne(
			{ steamId: o.steamId },
			{ $set: { banned: true, checkedAt: new Date(0) } }
		);
		const missingOf = async (id: string) => {
			const { items } = await adminListPayouts(config, NOW, staff.id);
			return items.find((i) => i.id === id)?.missing.map((r) => r.key);
		};
		steam.set(o.steamId, new Error("asked"));
		// The limit is counted at the player's level: below the minimum it is the
		// lowest one, and this order still fits.
		expect(await missingOf(o.id)).toEqual(["level", "steamBan"]);
		expect(await missingOf(fine.id)).toEqual([]);
		await ExchangeOrderModel.updateOne(
			{ _id: o.id },
			{ $set: { status: "delivered" } }
		);
		expect(await missingOf(o.id)).toEqual([]);
	});
});
