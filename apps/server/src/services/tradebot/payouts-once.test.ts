// #804 proofs for gem withdrawals the bot sends: ten "failed" or "gave up"
// reports for one withdrawal at once refund the gems and the stock exactly
// once (one ledger row), and a failure in the middle of the refund (after
// the order closed) leaves the withdrawal open, with nothing refunded, for
// the bot's retry. The single-report cases live in payouts.test.ts.
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	ExchangeOrderModel,
	LedgerEntryModel,
	NotificationModel,
	ProfileModel,
	StockModel,
} from "@hype/db";
import { withdrawGems } from "../commerce/exchange";
import {
	ledgerOf,
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { openWithdrawals } from "../commerce/testing/open-withdrawals";
import { type ArmedFailpoint, failOnCall } from "../market/testing/failpoint";
import {
	PAYOUTS_NOT_BEFORE,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";
import {
	claimPayout,
	recordPayoutSent,
	releasePayout,
	settlePayout,
} from "./payouts";
import { approvePayout } from "./payouts-admin";

setupTestDb("payouts-once");
beforeAll(openWithdrawals);

const N = 10;
const ID_BASE = 76_561_197_960_265_728n;
const OPEN = new Date(PAYOUTS_NOT_BEFORE.getTime() + 60_000);
const config: TradebotConfig = {
	...tradebotConfigFromEnv({}),
	enabled: true,
	payouts: { dailyRefined: 200, enabled: true, maxRefined: 50 },
};
const staff = {
	id: "64b000000000000000000009",
	name: "Staff",
	steamId: "76561198000000009",
};

let seq = 6_000_000_000;
const nextId = () => {
	seq += 1;
	return String(seq);
};

const stock = async () =>
	(await StockModel.findOne({ type: "refined" }).lean())?.quantity;

/** A withdrawal of 3 refined (3,000 gems) the bot claimed. */
async function claimed() {
	const userId = await makeUser({ gems: 3000 });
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
	const { order } = await withdrawGems(userId, 3, crypto.randomUUID());
	await approvePayout(order.id, staff, config, OPEN);
	await claimPayout(config, OPEN);
	return { id: order.id, userId };
}

async function sent() {
	const w = await claimed();
	const tradeOfferId = nextId();
	await recordPayoutSent(
		{ assetIds: [nextId(), nextId(), nextId()], orderId: w.id, tradeOfferId },
		OPEN
	);
	return { ...w, tradeOfferId };
}

const gemsOf = async (userId: Parameters<typeof profileOf>[0]) =>
	(await profileOf(userId))?.gems;

let armed: ArmedFailpoint | null = null;

beforeEach(async () => {
	await Promise.all([
		ExchangeOrderModel.deleteMany({}),
		NotificationModel.deleteMany({}),
		StockModel.deleteMany({}),
	]);
	await StockModel.create({ priceCents: 4, quantity: 1000, type: "refined" });
});
afterEach(() => {
	armed?.restore();
	armed = null;
});

describe("withdrawal refunds: once", () => {
	test("10 'failed' reports at once refund once, one ledger row", async () => {
		const w = await sent();
		expect(await gemsOf(w.userId)).toBe(0);
		const failed = {
			orderId: w.id,
			reason: "DECLINED",
			result: "failed",
			tradeOfferId: w.tradeOfferId,
		} as const;
		const { ok, failed: thrown } = await race(N, () => settlePayout(failed));
		expect(ok.filter((r) => !r.duplicate)).toHaveLength(1);
		expect(thrown).toHaveLength(0);
		expect(await gemsOf(w.userId)).toBe(3000);
		expect(await stock()).toBe(1000);
		expect(await ledgerOf(w.userId, "exchange.refund")).toHaveLength(1);
	});

	test("10 'player cannot trade' releases at once refund once", async () => {
		const w = await claimed();
		const input = { orderId: w.id, reason: "ESCROW" };
		const { ok } = await race(N, () => releasePayout(input));
		expect(ok.length).toBeGreaterThan(0);
		for (const r of ok) {
			expect(r).toEqual({ state: "returned" });
		}
		expect(await gemsOf(w.userId)).toBe(3000);
		expect(await stock()).toBe(1000);
		expect(await ledgerOf(w.userId, "exchange.refund")).toHaveLength(1);
	});

	test("a failure after the order closed leaves no half state; the retry refunds once", async () => {
		const w = await sent();
		const failed = {
			orderId: w.id,
			reason: "DECLINED",
			result: "failed",
			tradeOfferId: w.tradeOfferId,
		} as const;
		armed = failOnCall(LedgerEntryModel, "insertMany", 1);
		await expect(settlePayout(failed)).rejects.toThrow("failpoint");
		armed.restore();
		armed = null;
		expect(await gemsOf(w.userId)).toBe(0);
		expect(await stock()).toBe(997);
		expect(await ledgerOf(w.userId, "exchange.refund")).toHaveLength(0);
		const order = await ExchangeOrderModel.findById(w.id).lean();
		expect(order?.payout?.state).toBe("sent");
		expect(await settlePayout(failed)).toEqual({
			duplicate: false,
			state: "returned",
		});
		expect(await gemsOf(w.userId)).toBe(3000);
		expect(await ledgerOf(w.userId, "exchange.refund")).toHaveLength(1);
	});
});
