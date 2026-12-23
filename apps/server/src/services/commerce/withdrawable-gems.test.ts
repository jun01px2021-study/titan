// The two parts of a gem balance at the Bank and the Supply Store (#524): a
// withdrawal takes only gems that can be withdrawn and writes how many on the
// order, and a refund or a cancel gives each part its own gems back.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { ExchangeOrderModel, mongoose, StockModel } from "@hype/db";

import { exchangeOverview, getStock, withdrawGems } from "./exchange";
import { processOrders } from "./exchange-admin";
import { cancelWithdrawal } from "./exchange-cancel";
import { buySupplyOffer, cancelSupplyOrder } from "./supply/orders";
import { key, makeOffer } from "./supply/supply-fixtures";
import {
	makeUser,
	type Oid,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";
import { openWithdrawals } from "./testing/open-withdrawals";
import { checkWithdrawals, withdrawalRequirements } from "./withdrawal-rules";

setupTestDb("withdrawable-gems");
beforeAll(openWithdrawals);
beforeEach(async () => {
	await StockModel.deleteMany({});
	await StockModel.create({ priceCents: 5, quantity: 50, type: "refined" });
});

const makePlayer = (gems: number, gemsWithdrawable: number) =>
	makeUser({ gems }, { gemsWithdrawable });

/** [all gems, the part that can be withdrawn]. */
const partsOf = async (userId: Oid) => {
	const profile = await profileOf(userId);
	return [profile?.gems, profile?.gemsWithdrawable];
};

describe("withdrawing", () => {
	test("the order says how many gems came from the withdrawable part", async () => {
		const player = await makePlayer(5000, 3000);
		const { order } = await withdrawGems(player, 2, key());
		expect(await partsOf(player)).toEqual([3000, 1000]);
		const stored = await ExchangeOrderModel.findById(order.id).lean();
		expect(stored).toMatchObject({ gemsSpent: 2000, gemsWithdrawable: 2000 });
	});

	test("gems for spending here only are refused, with nothing taken", async () => {
		const player = await makePlayer(5000, 1000);
		await expect(withdrawGems(player, 2, key())).rejects.toMatchObject({
			code: "REQUIREMENTS_NOT_MET",
			details: { requirements: [{ have: 1000, key: "gems", need: 2000 }] },
			message:
				"You cannot withdraw this yet. Gems that can be withdrawn. You have 1,000 and need 2,000.",
		});
		expect(await partsOf(player)).toEqual([5000, 1000]);
		expect(await ExchangeOrderModel.countDocuments({ userId: player })).toBe(0);
		expect((await getStock()).refined.quantity).toBe(50);
	});

	test("two requests at once with gems for one make one order", async () => {
		const player = await makePlayer(5000, 1000);
		const { ok } = await race(2, () => withdrawGems(player, 1, key()));
		expect(ok).toHaveLength(1);
		expect(await partsOf(player)).toEqual([4000, 0]);
		expect((await getStock()).refined.quantity).toBe(49);
	});

	test("the Bank page gets both amounts", async () => {
		const player = await makePlayer(5000, 1000);
		expect((await exchangeOverview(player)).wallets).toMatchObject({
			gems: 5000,
			gemsWithdrawable: 1000,
		});
	});
});

describe("the requirement", () => {
	test("the Bank page asks for any at all: items can cost less than 1 refined", async () => {
		const some = await makePlayer(5000, 1);
		const none = await makePlayer(5000, 0);
		expect((await withdrawalRequirements(some)).allowed).toBe(true);
		const { allowed, requirements } = await withdrawalRequirements(none);
		expect(allowed).toBe(false);
		expect(requirements.filter((r) => r.state !== "met")).toEqual([
			{ have: 0, key: "gems", need: 1, state: "missing" },
		]);
	});

	test("an order that exists is judged by its own gems, not by what is left", async () => {
		const userId = await makePlayer(5000, 0);
		const amounts = [2000, 1999, null];
		const lists = await checkWithdrawals(
			amounts.map((gemsWithdrawable) => ({
				gems: 2000,
				order: {
					gemsWithdrawable,
					id: new mongoose.Types.ObjectId(),
					placedAt: new Date(),
				},
				refined: 2,
				userId,
			})),
			new Map(),
			new Date()
		);
		expect(
			lists.map((list) => list.find((r) => r.key === "gems")?.state)
		).toEqual(["met", "missing", "unknown"]);
	});
});

describe("giving gems back", () => {
	test("a cancelled withdrawal can be withdrawn again", async () => {
		const player = await makePlayer(5000, 2000);
		const { order } = await withdrawGems(player, 2, key());
		await cancelWithdrawal(player, order.id);
		await cancelWithdrawal(player, order.id);
		expect(await partsOf(player)).toEqual([5000, 2000]);
	});

	test("so can one that staff refunded", async () => {
		const player = await makePlayer(5000, 2000);
		const { order } = await withdrawGems(player, 2, key());
		await processOrders(
			"refund",
			{ orderId: order.id },
			{ id: new mongoose.Types.ObjectId(), name: "admin" }
		);
		expect(await partsOf(player)).toEqual([5000, 2000]);
	});

	test("a cancelled Supply Store order gives each part its own gems", async () => {
		const player = await makePlayer(1000, 600);
		const price = { currency: "gems" as const, price: 700 };
		const offerId = await makeOffer(price);
		const { order } = await buySupplyOffer(player, offerId, price, key());
		expect(await partsOf(player)).toEqual([300, 300]);
		await cancelSupplyOrder(player, order.id);
		expect(await partsOf(player)).toEqual([1000, 600]);
	});
});
