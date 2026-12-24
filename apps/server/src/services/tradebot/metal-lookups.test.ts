// A withdrawal of a player with gems from a metal trade that staff confirmed by
// hand: it goes out, by the bot or by staff, only after a look on Steam, with a
// note about it and the tick that the metal is still there.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { BOT_GEMS_HOLD_DAYS } from "@hype/contracts/withdrawal-limits";
import type { MetalLookup } from "@hype/contracts/withdrawal-requirements";
import {
	ExchangeOrderModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
	ServerLogModel,
	StockModel,
} from "@hype/db";

import { withdrawGems } from "../commerce/exchange";
import { previewOrders, processOrders } from "../commerce/exchange-admin";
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

/** The note, and the tick for these metal orders. */
const looked = (...metalStillThere: string[]) => ({
	lookupNote: NOTE,
	metalStillThere,
});
const approve = (id: string, lookup?: MetalLookup) =>
	approvePayout(id, staff, config, NOW, lookup);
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
			lookup: null,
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

	test("the note without the tick, or the tick without the note, is refused", async () => {
		const player = await makePlayer();
		const id = await withdrawal(player);
		const metal = await metalOrder(player, HOLD + HOUR);
		const other = await metalOrder(player, HOLD + 2 * HOUR);
		for (const lookup of [
			{ lookupNote: NOTE },
			looked(),
			looked(metal),
			{ metalStillThere: [metal, other] },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one order, tried in turn
			await expect(approve(id, lookup)).rejects.toMatchObject({
				code: "LOOKUP_REQUIRED",
				status: 409,
			});
		}
		expect((await stored(id))?.payout).toBeUndefined();
		expect((await stored(metal))?.tradeLookup).toBeUndefined();
		expect((await stored(other))?.tradeLookup).toBeUndefined();
	});

	test("the note is kept on the metal order and in the staff log, and asked once", async () => {
		const player = await makePlayer();
		const first = await withdrawal(player);
		const second = await withdrawal(player);
		const metal = await metalOrder(player, HOLD + HOUR);
		expect(await approve(first, looked(metal))).toEqual({ approved: true });
		expect((await stored(first))?.payout?.state).toBe("approved");
		const lookup = (await stored(metal))?.tradeLookup;
		expect(lookup).toMatchObject({ at: NOW, byName: "Staff", note: NOTE });
		expect(String(lookup?.byId)).toBe(staff.id);
		const log = await ServerLogModel.findOne({
			message: { $regex: `approved withdrawal ${first}` },
		}).lean();
		expect(log?.message).toContain(
			`metal order ${metal} looked up on Steam, metal still there: ${NOTE}`
		);
		// The next withdrawal still shows the trade, with who wrote what and when.
		expect(await rowOf(second)).toMatchObject({
			canApprove: true,
			metalTrades: [
				{
					lookup: { at: NOW.toISOString(), byName: "Staff", note: NOTE },
					orderId: metal,
				},
			],
		});
		expect(await approve(second)).toEqual({ approved: true });
	});

	test("too early while Steam can take the trade back, with a note too", async () => {
		const player = await makePlayer();
		const id = await withdrawal(player);
		const old = await metalOrder(player, HOLD + HOUR);
		const fresh = await metalOrder(player, HOLD - HOUR);
		const row = await rowOf(id);
		expect(row?.canApprove).toBe(false);
		expect(row?.metalTrades).toHaveLength(2);
		await expect(approve(id, looked(old, fresh))).rejects.toMatchObject({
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

describe("delivering it by hand", () => {
	const deliver = (target: Parameters<typeof processOrders>[1]) =>
		processOrders("deliver", target, staff);
	const statusOf = async (id: string) => (await stored(id))?.status;
	const placedAt = (id: string, ago: number) =>
		ExchangeOrderModel.updateOne(
			{ _id: id },
			{ $set: { date: new Date(NOW.getTime() - ago) } }
		);

	test("needs the note and the tick too, for a failed one as well", async () => {
		const player = await makePlayer();
		const orderId = await withdrawal(player);
		const metal = await metalOrder(player, HOLD + HOUR);
		await processOrders("fail", { orderId }, staff);
		expect(await previewOrders("deliver", { orderId })).toMatchObject({
			lookupTooEarly: false,
			metalTrades: [{ lookup: null, orderId: metal }],
		});
		for (const lookup of [{}, { lookupNote: NOTE }, looked()]) {
			// biome-ignore lint/performance/noAwaitInLoops: one order, tried in turn
			await expect(deliver({ orderId, ...lookup })).rejects.toMatchObject({
				code: "LOOKUP_REQUIRED",
				status: 409,
			});
		}
		expect(await statusOf(orderId)).toBe("failed");
		expect((await stored(metal))?.tradeLookup).toBeUndefined();

		await deliver({ orderId, ...looked(metal) });
		expect(await statusOf(orderId)).toBe("delivered");
		expect((await stored(metal))?.tradeLookup).toMatchObject({
			byName: "Staff",
			note: NOTE,
		});
		expect(
			await ServerLogModel.countDocuments({
				message: {
					$regex: `${orderId}.*metal order ${metal} looked up on Steam`,
				},
			})
		).toBe(1);
	});

	test("asks for nothing when the bot had it: the note came at approval", async () => {
		const player = await makePlayer();
		const orderId = await withdrawal(player);
		const metal = await metalOrder(player, HOLD + HOUR);
		await approve(orderId, looked(metal));
		await ExchangeOrderModel.updateOne(
			{ _id: orderId },
			{
				$set: { "payout.reason": "SEND_UNCLEAR", "payout.state": "review" },
			}
		);
		expect(await previewOrders("deliver", { orderId })).toMatchObject({
			lookupTooEarly: false,
			metalTrades: [{ lookup: { note: NOTE }, orderId: metal }],
		});
		await deliver({ checkedOnSteam: true, orderId });
		expect(await statusOf(orderId)).toBe("delivered");
	});

	test("too early is refused, whatever else staff confirmed", async () => {
		const player = await makePlayer();
		const orderId = await withdrawal(player);
		const metal = await metalOrder(player, HOLD - HOUR);
		expect((await previewOrders("deliver", { orderId })).lookupTooEarly).toBe(
			true
		);
		await expect(
			deliver({
				...looked(metal),
				orderId,
				seenRequirements: [{ key: "newGems", orderId, state: "missing" }],
			})
		).rejects.toMatchObject({ code: "LOOKUP_TOO_EARLY", status: 409 });
		expect(await statusOf(orderId)).toBe("pending");
		expect((await stored(metal))?.tradeLookup).toBeUndefined();
	});

	test("one that is too early closes none of the player's orders", async () => {
		const player = await makePlayer();
		const early = await withdrawal(player);
		const fine = await withdrawal(player);
		// Placed before the metal came in, so no trade stands behind it.
		await placedAt(fine, HOLD);
		const metal = await metalOrder(player, HOLD - HOUR);
		await expect(
			deliver({
				...looked(metal),
				seenRequirements: [
					{ key: "newGems", orderId: early, state: "missing" },
				],
				userId: String(player),
			})
		).rejects.toMatchObject({
			code: "LOOKUP_TOO_EARLY",
			details: { metalTrades: [{ orderId: metal }] },
		});
		expect(await statusOf(early)).toBe("pending");
		expect(await statusOf(fine)).toBe("pending");
		await deliver({ orderId: fine });
		expect(await statusOf(fine)).toBe("delivered");
	});

	test("nobody delivers their own withdrawal", async () => {
		const player = await makePlayer();
		const orderId = await withdrawal(player);
		const owner = { id: String(player), name: "Staff" };
		for (const target of [{ orderId }, { userId: owner.id }]) {
			// biome-ignore lint/performance/noAwaitInLoops: one order, tried in turn
			await expect(
				processOrders("deliver", target, owner)
			).rejects.toMatchObject({ code: "PAYOUT_OWN", status: 403 });
		}
		expect(await statusOf(orderId)).toBe("pending");
		await deliver({ orderId });
		expect(await statusOf(orderId)).toBe("delivered");
	});

	test("marking it failed and refunding it ask for nothing", async () => {
		const player = await makePlayer();
		const orderId = await withdrawal(player);
		const metal = await metalOrder(player, HOLD - HOUR);
		expect(await previewOrders("refund", { orderId })).toMatchObject({
			lookupTooEarly: false,
			metalTrades: [],
		});
		await processOrders("fail", { orderId }, staff);
		await processOrders("refund", { orderId }, staff);
		expect(await statusOf(orderId)).toBe("refunded");
		expect((await stored(metal))?.tradeLookup).toBeUndefined();
	});
});
