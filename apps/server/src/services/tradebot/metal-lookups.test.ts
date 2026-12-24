// A withdrawal of a player with gems from a metal trade that staff confirmed by
// hand: the bot gets it only after a look on Steam, with a note about it.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { BOT_GEMS_HOLD_DAYS } from "@hype/contracts/withdrawal-limits";
import {
	ExchangeOrderModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
	ServerLogModel,
	StockModel,
} from "@hype/db";

import { withdrawGems } from "../commerce/exchange";
import { confirmMetalOrder } from "../commerce/metal-orders";
import { makeUser, profileOf, setupTestDb } from "../commerce/test-helpers";
import { openWithdrawals } from "../commerce/testing/open-withdrawals";
import { clearFlagsCache } from "../core/flags";
import {
	PAYOUTS_NOT_BEFORE,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";
import { adminListPayouts, approvePayout } from "./payouts-admin";

setupTestDb("metal-lookups");
beforeAll(openWithdrawals);

const ID_BASE = 76_561_197_960_265_728n;
const HOUR = 3_600_000;
const HOLD = BOT_GEMS_HOLD_DAYS * 24 * HOUR;
const NOW = new Date(
	Math.max(Date.now(), PAYOUTS_NOT_BEFORE.getTime() + 60_000)
);
/** Every withdrawal here was placed at this moment. */
const PLACED = new Date(NOW.getTime() - HOUR);
const NOTE = "Jia Wei looked today: trade complete, metal still there";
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

type Oid = mongoose.Types.ObjectId;

async function makePlayer(): Promise<Oid> {
	const userId = await makeUser({ gems: 9000 });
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
	return userId;
}

async function withdrawal(userId: Oid): Promise<string> {
	const { order } = await withdrawGems(userId, 3, crypto.randomUUID());
	await ExchangeOrderModel.updateOne(
		{ _id: order.id },
		{ $set: { date: PLACED } }
	);
	return order.id;
}

/** Staff confirmed 2 refined of this player by hand, this long before NOW. */
async function metalOrder(userId: Oid, ago: number): Promise<string> {
	const order = await ExchangeOrderModel.create({
		amount: 1800,
		metalRefined: 2,
		status: "awaiting_trade",
		type: "Buy Gems",
		userId,
	});
	const id = String(order._id);
	await confirmMetalOrder(id, staff);
	// The ledger keeps its dates: only the driver itself can move one back.
	await LedgerEntryModel.collection.updateOne(
		{ reason: "exchange.buy", refId: id, userId },
		{ $set: { createdAt: new Date(NOW.getTime() - ago) } }
	);
	return id;
}

const approve = (id: string, note?: string) =>
	approvePayout(id, staff, config, NOW, note);
const rowOf = async (id: string) =>
	(await adminListPayouts(config, NOW, staff.id)).items.find(
		(r) => r.id === id
	);
const stored = (id: string) => ExchangeOrderModel.findById(id).lean();

beforeEach(async () => {
	await Promise.all([
		ExchangeOrderModel.deleteMany({}),
		ServerLogModel.deleteMany({}),
		StockModel.deleteMany({}),
	]);
	clearFlagsCache();
	await StockModel.create({ priceCents: 4, quantity: 1000, type: "refined" });
});

describe("gems from a metal trade that staff confirmed by hand", () => {
	test("the list names the order, and no note means no approval", async () => {
		const player = await makePlayer();
		const id = await withdrawal(player);
		const metal = await metalOrder(player, HOLD + HOUR);
		const trade = {
			confirmedAt: new Date(NOW.getTime() - HOLD - HOUR).toISOString(),
			gems: 1800,
			lookupFrom: new Date(NOW.getTime() - HOUR).toISOString(),
			orderId: metal,
			refined: 2,
		};
		expect(await rowOf(id)).toMatchObject({
			canApprove: true,
			metalTrades: [trade],
		});
		await expect(approve(id)).rejects.toMatchObject({
			code: "LOOKUP_REQUIRED",
			details: { metalTrades: [trade] },
			status: 409,
		});
		expect((await stored(id))?.payout).toBeUndefined();
		expect((await stored(metal))?.tradeLookup).toBeUndefined();
	});

	test("the note is kept on the metal order and in the staff log, and asked once", async () => {
		const player = await makePlayer();
		const first = await withdrawal(player);
		const second = await withdrawal(player);
		const metal = await metalOrder(player, HOLD + HOUR);
		expect(await approve(first, NOTE)).toEqual({ approved: true });
		expect((await stored(first))?.payout?.state).toBe("approved");
		const lookup = (await stored(metal))?.tradeLookup;
		expect(lookup).toMatchObject({ at: NOW, note: NOTE });
		expect(String(lookup?.byId)).toBe(staff.id);
		const log = await ServerLogModel.findOne({
			message: { $regex: `approved withdrawal ${first}` },
		}).lean();
		expect(log?.message).toContain(
			`metal order ${metal} looked up on Steam: ${NOTE}`
		);
		expect((await rowOf(second))?.metalTrades).toEqual([]);
		expect(await approve(second)).toEqual({ approved: true });
	});

	test("too early while Steam can take the trade back, with a note too", async () => {
		const player = await makePlayer();
		const id = await withdrawal(player);
		const old = await metalOrder(player, HOLD + HOUR);
		await metalOrder(player, HOLD - HOUR);
		const row = await rowOf(id);
		expect(row?.canApprove).toBe(false);
		expect(row?.metalTrades).toHaveLength(2);
		await expect(approve(id, NOTE)).rejects.toMatchObject({
			code: "LOOKUP_TOO_EARLY",
			status: 409,
		});
		expect((await stored(id))?.payout).toBeUndefined();
		expect((await stored(old))?.tradeLookup).toBeUndefined();
	});

	test("a trade after the withdrawal, or of somebody else, asks for nothing", async () => {
		const player = await makePlayer();
		const id = await withdrawal(player);
		await metalOrder(player, HOUR / 2);
		await metalOrder(await makePlayer(), HOLD + HOUR);
		expect(await rowOf(id)).toMatchObject({
			canApprove: true,
			metalTrades: [],
		});
		expect(await approve(id)).toEqual({ approved: true });
	});
});
