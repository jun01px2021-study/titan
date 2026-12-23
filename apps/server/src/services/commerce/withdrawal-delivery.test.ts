// Staff hand a withdrawal over themselves (#1695): what the player does not
// meet is shown first, and delivering it anyway needs their word for it.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	ExchangeOrderModel,
	mongoose,
	ProfileModel,
	ServerLogModel,
	ServerPlaytimeModel,
	SteamBanCheckModel,
	StockModel,
	WithdrawalSettingsModel,
} from "@hype/db";

import { withdrawGems } from "./exchange";
import { adminQueue, previewOrders, processOrders } from "./exchange-admin";
import { setSteamBanReader } from "./steam-bans";
import { makeUser, profileOf, setupTestDb } from "./test-helpers";
import { cleanSteamAnswer } from "./testing/open-withdrawals";

setupTestDb("withdrawal-delivery");

const DAY_MS = 86_400_000;
const staff = { id: String(new mongoose.Types.ObjectId()), name: "Staff" };

let steamIsDown = false;
let asked = 0;
beforeAll(() =>
	setSteamBanReader((steamId) => {
		asked += 1;
		return steamIsDown
			? Promise.reject(new Error("down"))
			: Promise.resolve(cleanSteamAnswer(steamId));
	})
);
afterAll(() => setSteamBanReader(null));

beforeEach(async () => {
	steamIsDown = false;
	asked = 0;
	await Promise.all(
		[
			ExchangeOrderModel,
			ServerLogModel,
			ServerPlaytimeModel,
			SteamBanCheckModel,
			StockModel,
			WithdrawalSettingsModel,
		].map((m) => m.collection.deleteMany({}))
	);
	await StockModel.create({ priceCents: 4, quantity: 1000, type: "refined" });
});

/** The open withdrawal of a player who met every default requirement. */
async function withdrawal() {
	const userId = await makeUser(
		{ gems: 100_000 },
		{ joinedAt: new Date(Date.now() - 20 * DAY_MS), score: 25_000 }
	);
	const steamId = (await profileOf(userId))?.steamId ?? "";
	await ServerPlaytimeModel.create({ steamId, total: 36_000 });
	const { order } = await withdrawGems(userId, 5, crypto.randomUUID());
	return { orderId: order.id, steamId, userId };
}

const dropLevel = (userId: mongoose.Types.ObjectId) =>
	ProfileModel.updateOne({ userId }, { $set: { score: 0 } });
const statusOf = async (id: string) =>
	(await ExchangeOrderModel.findById(id).lean())?.status;
const lastLog = async () =>
	JSON.stringify(await ServerLogModel.findOne().sort({ _id: -1 }).lean());

describe("a withdrawal delivered by hand", () => {
	test("needs nothing more while the player meets everything", async () => {
		const { orderId } = await withdrawal();
		expect((await previewOrders("deliver", { orderId })).unmet).toEqual([]);
		await processOrders("deliver", { orderId }, staff);
		expect(await statusOf(orderId)).toBe("delivered");
		expect(await lastLog()).not.toContain("did not meet");
	});

	test("is refused until staff confirm what is not met, and then logged", async () => {
		const { orderId, userId } = await withdrawal();
		await dropLevel(userId);
		const { unmet } = await previewOrders("deliver", { orderId });
		expect(unmet.map((u) => [u.id, u.missing.map((r) => r.key)])).toEqual([
			[orderId, ["level"]],
		]);
		await expect(
			processOrders("deliver", { orderId }, staff)
		).rejects.toMatchObject({ code: "REQUIREMENTS_NOT_MET", status: 409 });
		// The whole player's row is refused the same way.
		await expect(
			processOrders("deliver", { userId: String(userId) }, staff)
		).rejects.toMatchObject({ code: "REQUIREMENTS_NOT_MET" });
		expect(await statusOf(orderId)).toBe("pending");
		await processOrders(
			"deliver",
			{ orderId, overrideRequirements: true },
			staff
		);
		expect(await statusOf(orderId)).toBe("delivered");
		expect(await lastLog()).toContain(
			`did not meet the requirements: ${orderId} (Level 25)`
		);
	});

	test("counts as not checked while Steam does not answer", async () => {
		const { orderId } = await withdrawal();
		await SteamBanCheckModel.deleteMany({});
		steamIsDown = true;
		const { unmet } = await previewOrders("deliver", { orderId });
		expect(unmet[0]?.missing).toMatchObject([
			{ key: "steamBan", state: "unknown" },
		]);
		await expect(
			processOrders("deliver", { orderId }, staff)
		).rejects.toMatchObject({ code: "REQUIREMENTS_NOT_MET" });
	});

	test("can always be refunded or marked failed", async () => {
		const a = await withdrawal();
		const b = await withdrawal();
		await dropLevel(a.userId);
		await dropLevel(b.userId);
		expect(
			(await previewOrders("refund", { orderId: a.orderId })).unmet
		).toEqual([]);
		await processOrders("refund", { orderId: a.orderId }, staff);
		await processOrders("fail", { orderId: b.orderId }, staff);
		expect(await statusOf(a.orderId)).toBe("refunded");
		expect(await statusOf(b.orderId)).toBe("failed");
	});
});

test("keys need no requirement, and Steam is not asked about them", async () => {
	const userId = await makeUser();
	const order = await ExchangeOrderModel.create({
		amount: 2,
		date: new Date(),
		status: "pending",
		type: "Buy Keys",
		userId,
	});
	await processOrders("deliver", { orderId: String(order._id) }, staff);
	expect(await statusOf(String(order._id))).toBe("delivered");
	expect(asked).toBe(0);
});

test("the queue names what is not met, without asking Steam", async () => {
	const short = await withdrawal();
	const fine = await withdrawal();
	await dropLevel(short.userId);
	asked = 0;
	const rows = await adminQueue();
	const unmetOf = (userId: unknown) =>
		rows.find((r) => r.user.id === String(userId))?.unmet.map((r) => r.key);
	expect(unmetOf(short.userId)).toEqual(["level"]);
	expect(unmetOf(fine.userId)).toEqual([]);
	expect(asked).toBe(0);
});
