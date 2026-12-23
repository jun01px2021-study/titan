// Staff lists of the key payment console: search, filters and sort order.
// Runs against the local replica set in a throwaway database.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import {
	KeyPaymentModel,
	KeyPaymentOrderModel,
	mongoose,
	ProfileModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { ownTradeUrl } from "../../testing/trade-url";
import { adminListOrders, adminListPayments } from "./admin-lists";
import type { TradebotConfig } from "./config";
import { createOrder } from "./orders";

const DB_URL = process.env.TRADEBOT_TEST_DB ?? SERVER_TEST_DB_URL;
const { ObjectId } = mongoose.Types;

const config: TradebotConfig = {
	botSteamId: "76561198000000001",
	configured: true,
	enabled: true,
	heartbeatMaxAgeMs: null,
	hmacSecrets: ["hmac-secret-for-tests-0123456789abcdef-xyz"],
	keysPerMonth: 2,
	keysPerYear: 20,
	keyValueCents: 180,
	maxBotFulfilsPerHour: 10_000,
	maxMonths: 12,
	orderTtlMs: 30 * 60_000,
	payouts: { dailyRefined: 200, enabled: false, maxRefined: 50 },
	tokenSha256s: [],
	tradeUrl:
		"https://steamcommunity.com/tradeoffer/new/?partner=39734273&token=abcdEFGH",
};

const PAYER = "76561198200000001";
const OTHER = "76561198200000002";
const payerId = new ObjectId();
const otherId = new ObjectId();

/** One received payment, created `minutesAgo` minutes in the past. */
function payment(
	tradeOfferId: string,
	minutesAgo: number,
	fields: Record<string, unknown> = {}
) {
	const at = new Date(Date.now() - minutesAgo * 60_000);
	return {
		createdAt: at,
		keys: 2,
		orderId: new ObjectId(),
		receivedAt: at,
		steamId: PAYER,
		tradeOfferId,
		updatedAt: at,
		userId: payerId,
		...fields,
	};
}

const offers = (rows: { tradeOfferId: string }[]) =>
	rows.map((r) => r.tradeOfferId);

beforeAll(async () => {
	await mongoose.connect(DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[KeyPaymentModel, KeyPaymentOrderModel, ProfileModel].map((m) => m.init())
	);
	await ProfileModel.create([
		{
			name: "Keyholder",
			steamId: PAYER,
			tradeUrl: ownTradeUrl(PAYER),
			userId: payerId,
		},
		{
			name: "Somebody",
			steamId: OTHER,
			tradeUrl: ownTradeUrl(OTHER),
			userId: otherId,
		},
	]);
	await KeyPaymentModel.collection.insertMany([
		payment("8100000001", 30, { source: "bot" }),
		payment("8100000002", 20, { source: "manual" }),
		payment("8100000003", 10, {
			refund: { flaggedAt: new Date(), reason: "CHARGEBACK" },
			source: "bot",
		}),
		payment("8100000004", 5, {
			source: "bot",
			steamId: OTHER,
			userId: otherId,
		}),
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("adminListPayments", () => {
	test("newest first by default, oldest first on request", async () => {
		const newest = await adminListPayments({});
		expect(offers(newest.items)).toEqual([
			"8100000004",
			"8100000003",
			"8100000002",
			"8100000001",
		]);
		const oldest = await adminListPayments({ sort: "oldest" });
		expect(offers(oldest.items)).toEqual([
			"8100000001",
			"8100000002",
			"8100000003",
			"8100000004",
		]);
	});

	test("filters by source", async () => {
		const manual = await adminListPayments({ source: "manual" });
		expect(offers(manual.items)).toEqual(["8100000002"]);
		expect(manual.total).toBe(1);
		const bot = await adminListPayments({ source: "bot" });
		expect(bot.total).toBe(3);
	});

	test("filters by refund flag", async () => {
		const flagged = await adminListPayments({ refund: "flagged" });
		expect(offers(flagged.items)).toEqual(["8100000003"]);
		const clean = await adminListPayments({ refund: "clean", sort: "oldest" });
		expect(offers(clean.items)).toEqual([
			"8100000001",
			"8100000002",
			"8100000004",
		]);
	});

	test("searches trade offer id, SteamID and player name", async () => {
		const byOffer = await adminListPayments({ q: "8100000002" });
		expect(offers(byOffer.items)).toEqual(["8100000002"]);
		const bySteam = await adminListPayments({ q: OTHER });
		expect(offers(bySteam.items)).toEqual(["8100000004"]);
		const byName = await adminListPayments({ q: "keyholder", source: "bot" });
		expect(offers(byName.items)).toEqual(["8100000003", "8100000001"]);
	});

	test("totals still count every unflagged payment", async () => {
		const filtered = await adminListPayments({ source: "manual" });
		expect(filtered.totals).toEqual({ keys: 6, payments: 3 });
	});
});

describe("adminListOrders", () => {
	test("newest first by default, oldest first on request", async () => {
		const first = await createOrder(payerId, { months: 1 }, config);
		await new Promise((r) => setTimeout(r, 20));
		const second = await createOrder(otherId, { months: 1 }, config);
		const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
		const newest = await adminListOrders({}, config);
		expect(ids(newest.items)).toEqual([second.order.id, first.order.id]);
		const oldest = await adminListOrders({ sort: "oldest" }, config);
		expect(ids(oldest.items)).toEqual([first.order.id, second.order.id]);
	});
});
