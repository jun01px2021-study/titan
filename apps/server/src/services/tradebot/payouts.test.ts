// Gem withdrawals sent by the bot: off until the switch and the date allow it,
// only what staff approved, never twice, gems back once when an offer fails,
// and staff keep delivering by hand all the while.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	ExchangeOrderModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	ServerLogModel,
	StockModel,
} from "@hype/db";
import { withdrawGems } from "../commerce/exchange";
import { adminQueue, processOrders } from "../commerce/exchange-admin";
import {
	ledgerOf,
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { openWithdrawals } from "../commerce/testing/open-withdrawals";
import {
	PAYOUTS_NOT_BEFORE,
	payoutsOpen,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";
import { PAYOUT_SENDING_MAX_MS } from "./payout-order";
import {
	claimPayout,
	recordPayoutActive,
	recordPayoutSent,
	releasePayout,
	settlePayout,
} from "./payouts";
import {
	adminListPayouts,
	approvePayout,
	countPayoutsForStaff,
	takeBackPayout,
} from "./payouts-admin";
import { listOpenPayouts } from "./payouts-open";

setupTestDb("payouts");
beforeAll(openWithdrawals);

const ID_BASE = 76_561_197_960_265_728n;
const OPEN = new Date(PAYOUTS_NOT_BEFORE.getTime() + 60_000);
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

let seq = 5_000_000_000;
const nextId = () => {
	seq += 1;
	return String(seq);
};
const assets = (n: number) => Array.from({ length: n }, nextId);

const stock = async () =>
	(await StockModel.findOne({ type: "refined" }).lean())?.quantity;
const orderOf = (id: string) => ExchangeOrderModel.findById(id).lean();
const stateOf = async (id: string) => (await orderOf(id))?.payout?.state;

/** A player who asked for `refined` metal (1,000 gems each), not handed over yet. */
async function withdrawal(refined = 3, extra: Record<string, unknown> = {}) {
	const userId = await makeUser({ gems: refined * 1000 }, extra);
	const steamId = (await profileOf(userId))?.steamId ?? "";
	const account = BigInt(steamId) - ID_BASE;
	await ProfileModel.updateOne(
		{ userId },
		{
			$set: {
				tradeUrl: `https://steamcommunity.com/tradeoffer/new/?partner=${account}&token=abcdEFGH`,
				...extra,
			},
		}
	);
	const { order } = await withdrawGems(userId, refined, crypto.randomUUID());
	return { id: order.id, refined, steamId, userId };
}

async function approved(refined = 3) {
	const w = await withdrawal(refined);
	await approvePayout(w.id, staff, config, OPEN);
	return w;
}

async function sent(refined = 3) {
	const w = await approved(refined);
	await claimPayout(config, OPEN);
	const offer = {
		assetIds: assets(refined),
		orderId: w.id,
		tradeOfferId: nextId(),
	};
	await recordPayoutSent(offer, OPEN);
	return { ...w, ...offer };
}

const delivered = (w: { id: string; tradeOfferId: string }) =>
	({
		orderId: w.id,
		result: "delivered",
		tradeId: `9${w.tradeOfferId}`,
		tradeOfferId: w.tradeOfferId,
		tradeStatus: 3,
	}) as const;

const failed = (w: { id: string; tradeOfferId: string }) =>
	({
		orderId: w.id,
		reason: "DECLINED",
		result: "failed",
		tradeOfferId: w.tradeOfferId,
	}) as const;

const gemsOf = async (w: { userId: mongoose.Types.ObjectId }) =>
	(await profileOf(w.userId))?.gems;

beforeEach(async () => {
	await Promise.all([
		ExchangeOrderModel.deleteMany({}),
		NotificationModel.deleteMany({}),
		StockModel.deleteMany({}),
	]);
	await StockModel.create({ priceCents: 4, quantity: 1000, type: "refined" });
});

describe("the switch", () => {
	test("is off by default, and never on before the start date", () => {
		expect(tradebotConfigFromEnv({}).payouts.enabled).toBe(false);
		expect(PAYOUTS_NOT_BEFORE.toISOString()).toBe("2026-12-23T07:35:00.000Z");
		const before = new Date(PAYOUTS_NOT_BEFORE.getTime() - 1);
		expect(payoutsOpen(config, before)).toBe(false);
		expect(payoutsOpen(config, PAYOUTS_NOT_BEFORE)).toBe(true);
		expect(
			payoutsOpen(
				{ ...config, payouts: { ...config.payouts, enabled: false } },
				OPEN
			)
		).toBe(false);
		expect(payoutsOpen({ ...config, enabled: false }, OPEN)).toBe(false);
	});

	test("while it is off nothing is approved or handed out, and staff deliver as before", async () => {
		const off = { ...config, payouts: { ...config.payouts, enabled: false } };
		const w = await withdrawal();
		await expect(approvePayout(w.id, staff, off, OPEN)).rejects.toMatchObject({
			code: "PAYOUTS_OFF",
		});
		const early = new Date(PAYOUTS_NOT_BEFORE.getTime() - 1);
		await expect(
			approvePayout(w.id, staff, config, early)
		).rejects.toMatchObject({ code: "PAYOUTS_OFF" });

		// Approved earlier, switched off again: the bot gets nothing.
		await approvePayout(w.id, staff, config, OPEN);
		expect(await claimPayout(off, OPEN)).toBeNull();
		expect(await claimPayout(config, early)).toBeNull();
		expect(await stateOf(w.id)).toBe("approved");
		await takeBackPayout(w.id, staff, OPEN);

		expect((await adminQueue()).length).toBe(1);
		await processOrders("deliver", { orderId: w.id }, staff);
		const order = await orderOf(w.id);
		expect(order?.status).toBe("delivered");
		expect(order?.payout).toBeUndefined();
	});
});

describe("approve and claim", () => {
	test("the bot learns exactly what the withdrawal says, once", async () => {
		const w = await approved(4);
		const { ok, failed: refused } = await race(6, () =>
			claimPayout(config, OPEN)
		);
		const handed = ok.filter(Boolean);
		expect(handed).toEqual([
			{
				message: `titan.tf withdrawal ${w.id}`,
				orderId: w.id,
				refined: 4,
				since: expect.any(String),
				steamId: w.steamId,
				token: "abcdEFGH",
			},
		]);
		for (const error of refused) {
			expect(error).toMatchObject({ code: "PAYOUT_BUSY" });
		}
		expect(await claimPayout(config, OPEN)).toBeNull();
		expect(
			await ServerLogModel.countDocuments({
				message: { $regex: `approved withdrawal ${w.id}` },
			})
		).toBe(1);
	});

	test("only one withdrawal is sent at a time", async () => {
		const first = await approved(1);
		const second = await approved(1);
		const one = await claimPayout(config, OPEN);
		expect(one?.orderId).toBe(first.id);
		await expect(claimPayout(config, OPEN)).rejects.toMatchObject({
			code: "PAYOUT_BUSY",
		});
		expect(await stateOf(second.id)).toBe("approved");
	});

	test("a withdrawal nobody approved is never handed out", async () => {
		await withdrawal();
		expect(await claimPayout(config, OPEN)).toBeNull();
	});

	test("over the limit, or a trade link of another account: not approved", async () => {
		const big = await withdrawal(51);
		await expect(
			approvePayout(big.id, staff, config, OPEN)
		).rejects.toMatchObject({ code: "PAYOUT_TOO_LARGE" });
		const other = await withdrawal();
		await ProfileModel.updateOne(
			{ userId: other.userId },
			{
				$set: {
					tradeUrl:
						"https://steamcommunity.com/tradeoffer/new/?partner=12345&token=abcdEFGH",
				},
			}
		);
		await expect(
			approvePayout(other.id, staff, config, OPEN)
		).rejects.toMatchObject({ code: "PAYOUT_TRADE_URL" });
		expect(await stateOf(other.id)).toBeUndefined();
	});

	test("a trade link changed after the approval goes to staff, not to the new account", async () => {
		const w = await approved();
		await ProfileModel.updateOne(
			{ userId: w.userId },
			{
				$set: {
					tradeUrl:
						"https://steamcommunity.com/tradeoffer/new/?partner=12345&token=abcdEFGH",
				},
			}
		);
		expect(await claimPayout(config, OPEN)).toBeNull();
		expect((await orderOf(w.id))?.payout).toMatchObject({
			reason: "PAYOUT_TRADE_URL",
			state: "review",
		});
	});

	test("the daily limit holds the next one back until there is room", async () => {
		const tight = {
			...config,
			payouts: { ...config.payouts, dailyRefined: 5 },
		};
		const first = await approved(3);
		const second = await approved(3);
		await claimPayout(tight, OPEN);
		await recordPayoutSent(
			{ assetIds: assets(3), orderId: first.id, tradeOfferId: nextId() },
			OPEN
		);
		expect(await claimPayout(tight, OPEN)).toBeNull();
		expect(await stateOf(second.id)).toBe("approved");
		const tomorrow = new Date(OPEN.getTime() + 86_400_001);
		expect((await claimPayout(tight, tomorrow))?.orderId).toBe(second.id);
	});
});

describe("the offer", () => {
	test("must hold as much metal as the withdrawal says", async () => {
		const w = await approved(3);
		await claimPayout(config, OPEN);
		const same = nextId();
		for (const assetIds of [assets(2), assets(4), [same, same, nextId()]]) {
			// biome-ignore lint/performance/noAwaitInLoops: one claim, tried in turn
			await expect(
				recordPayoutSent({ assetIds, orderId: w.id, tradeOfferId: nextId() })
			).rejects.toMatchObject({ code: "PAYOUT_MISMATCH" });
		}
		expect(await stateOf(w.id)).toBe("sending");
	});

	test("is recorded once; a second offer for the same withdrawal is refused", async () => {
		const w = await sent();
		expect(
			await recordPayoutSent({
				assetIds: w.assetIds,
				orderId: w.id,
				tradeOfferId: w.tradeOfferId,
			})
		).toEqual({ recorded: true });
		await expect(
			recordPayoutSent({
				assetIds: assets(3),
				orderId: w.id,
				tradeOfferId: nextId(),
			})
		).rejects.toMatchObject({ code: "PAYOUT_NOT_OPEN" });
		expect((await orderOf(w.id))?.payout?.tradeOfferId).toBe(w.tradeOfferId);
	});

	test("tells the player once when it can be accepted", async () => {
		const w = await sent();
		const input = { orderId: w.id, tradeOfferId: w.tradeOfferId };
		const { ok } = await race(4, () => recordPayoutActive(input, OPEN));
		expect(ok.filter((r) => r.notified)).toHaveLength(1);
		expect(
			await NotificationModel.countDocuments({
				recipientId: w.userId,
				type: "exchange.offer",
			})
		).toBe(1);
		expect((await listOpenPayouts())[0]).toMatchObject({
			active: true,
			orderId: w.id,
			token: "",
			tradeOfferId: w.tradeOfferId,
		});
	});
});

describe("the end of an offer", () => {
	test("delivered: the order closes once and no gems come back", async () => {
		const w = await sent();
		const { ok } = await race(5, () => settlePayout(delivered(w)));
		expect(ok.filter((r) => !r.duplicate)).toHaveLength(1);
		expect(await orderOf(w.id)).toMatchObject({
			payout: { state: "done", tradeStatus: 3 },
			status: "delivered",
		});
		expect(await gemsOf(w)).toBe(0);
		expect(await stock()).toBe(997);
		// A late "failed" cannot refund metal the player already has.
		expect(await settlePayout(failed(w))).toEqual({
			duplicate: true,
			state: "done",
		});
		expect(await gemsOf(w)).toBe(0);
	});

	test("failed: gems and stock come back exactly once", async () => {
		const w = await sent();
		const { ok } = await race(5, () => settlePayout(failed(w)));
		expect(ok.filter((r) => !r.duplicate)).toHaveLength(1);
		expect(await gemsOf(w)).toBe(3000);
		expect(await stock()).toBe(1000);
		expect(await ledgerOf(w.userId, "exchange.refund")).toHaveLength(1);
		expect(await orderOf(w.id)).toMatchObject({
			payout: { reason: "DECLINED", state: "returned" },
			status: "refunded",
		});
		// Refunded means closed: it can neither be approved nor sent again.
		await expect(
			approvePayout(w.id, staff, config, OPEN)
		).rejects.toMatchObject({ code: "PAYOUT_NOT_OPEN" });
		expect(await claimPayout(config, OPEN)).toBeNull();
	});

	test("a trade that is not complete delivers nothing", async () => {
		const w = await sent();
		expect(() => settlePayout({ ...delivered(w), tradeStatus: 1 })).toThrow(
			"Only a complete Steam trade"
		);
		expect(await stateOf(w.id)).toBe("sent");
	});

	test("another offer's result changes nothing", async () => {
		const w = await sent();
		await expect(
			settlePayout(failed({ ...w, tradeOfferId: nextId() }))
		).rejects.toMatchObject({ code: "PAYOUT_NOT_OPEN" });
		expect(await gemsOf(w)).toBe(0);
	});
});

describe("giving up", () => {
	test("the player cannot trade: gems back once, replay safe", async () => {
		const w = await approved();
		await claimPayout(config, OPEN);
		const input = { orderId: w.id, reason: "ESCROW" };
		expect(await releasePayout(input)).toEqual({ state: "returned" });
		expect(await releasePayout(input)).toEqual({ state: "returned" });
		expect(await gemsOf(w)).toBe(3000);
		expect(await stock()).toBe(1000);
	});

	test("once an offer exists no reason refunds by itself", async () => {
		const w = await sent();
		await expect(
			releasePayout({ orderId: w.id, reason: "ESCROW" })
		).rejects.toMatchObject({ code: "PAYOUT_NOT_OPEN" });
		expect(await gemsOf(w)).toBe(0);
	});

	test("an unclear send waits for staff; they can refund or deliver it", async () => {
		const w = await approved();
		await claimPayout(config, OPEN);
		expect(
			await releasePayout({ orderId: w.id, reason: "UNKNOWN_SEND" })
		).toEqual({ state: "review" });
		expect(await gemsOf(w)).toBe(0);
		expect(await claimPayout(config, OPEN)).toBeNull();
		expect(await countPayoutsForStaff(OPEN)).toBe(1);
		const looked = { checkedOnSteam: true, orderId: w.id };
		await processOrders("refund", looked, staff);
		expect(await gemsOf(w)).toBe(3000);
		expect(await stateOf(w.id)).toBe("returned");
		expect(await countPayoutsForStaff(OPEN)).toBe(0);
	});
});

describe("staff and the bot", () => {
	test("staff cannot deliver or refund by hand what the bot is sending", async () => {
		const w = await sent();
		expect(await adminQueue()).toEqual([]);
		for (const action of ["deliver", "refund", "fail"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one order, tried in turn
			await processOrders(action, { orderId: w.id }, staff).catch(() => null);
		}
		expect((await orderOf(w.id))?.status).toBe("pending");
		expect(await gemsOf(w)).toBe(0);
	});

	test("a hand-over and a delivery by hand at the same moment: one wins", async () => {
		const w = await withdrawal();
		await Promise.allSettled([
			approvePayout(w.id, staff, config, OPEN),
			processOrders("deliver", { orderId: w.id }, staff),
		]);
		const order = await orderOf(w.id);
		const byHand = order?.status === "delivered" && !order.payout;
		const byBot =
			order?.status === "pending" && order.payout?.state === "approved";
		expect(byHand !== byBot).toBe(true);
	});

	test("take back: before the claim at once, after it only when it is stale", async () => {
		const w = await approved();
		expect(await takeBackPayout(w.id, staff, OPEN)).toEqual({ state: "none" });
		expect((await adminQueue()).length).toBe(1);

		await approvePayout(w.id, staff, config, OPEN);
		await claimPayout(config, OPEN);
		await expect(takeBackPayout(w.id, staff, OPEN)).rejects.toMatchObject({
			code: "PAYOUT_BUSY",
		});
		const later = new Date(OPEN.getTime() + PAYOUT_SENDING_MAX_MS + 1);
		expect(await countPayoutsForStaff(later)).toBe(1);
		expect(await takeBackPayout(w.id, staff, later)).toEqual({
			state: "review",
		});
		// The late bot cannot record an offer any more, so it cancels it.
		await expect(
			recordPayoutSent({
				assetIds: assets(3),
				orderId: w.id,
				tradeOfferId: nextId(),
			})
		).rejects.toMatchObject({ code: "PAYOUT_NOT_OPEN" });
	});

	test("the staff list shows every open withdrawal and where it is", async () => {
		const byHand = await withdrawal(2);
		const bot = await sent(3);
		const list = await adminListPayouts(config, OPEN);
		expect(list.enabled).toBe(true);
		expect(list.items.map((i) => [i.id, i.refined, i.state])).toEqual([
			[bot.id, 3, "sent"],
			[byHand.id, 2, null],
		]);
		expect((await adminListPayouts(tradebotConfigFromEnv({}))).enabled).toBe(
			false
		);
	});
});
