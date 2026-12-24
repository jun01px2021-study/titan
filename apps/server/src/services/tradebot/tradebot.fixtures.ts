// Shared by the trade bot suites (tradebot*.test.ts): the test config, payers,
// orders and offers. Test-only; never imported by the app.
import { afterAll, beforeAll, expect } from "bun:test";
import {
	DonationModel,
	KeyPaymentModel,
	KeyPaymentOrderModel,
	KeyTradeOfferModel,
	mongoose,
	NotificationModel,
	PaymentOrderModel,
	ProfileModel,
	TradeBotHeartbeatModel,
	TradeBotNonceModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { ownTradeUrl } from "../../testing/trade-url";
import { claimOrder, matchOrder } from "./bot-orders";
import type { TradebotConfig } from "./config";
import type { FulfilInput } from "./fulfil";
import { createOrder } from "./orders";
import { sha256Hex } from "./signing";

const DB_URL = process.env.TRADEBOT_TEST_DB ?? SERVER_TEST_DB_URL;

export const { ObjectId } = mongoose.Types;

export const TOKEN = "bot-token-for-tests-0123456789abcdef";
export const HMAC = "hmac-secret-for-tests-0123456789abcdef-xyz";

export const config: TradebotConfig = {
	botSteamId: "76561198000000001",
	configured: true,
	enabled: true,
	heartbeatMaxAgeMs: null,
	hmacSecrets: [HMAC],
	keysPerMonth: 2,
	keysPerYear: 20,
	keyValueCents: 180,
	maxBotFulfilsPerHour: 10_000,
	maxMonths: 12,
	orderTtlMs: 30 * 60_000,
	payouts: { dailyRefined: 200, enabled: false, maxRefined: 50 },
	tokenSha256s: [sha256Hex(TOKEN)],
	tradeUrl:
		"https://steamcommunity.com/tradeoffer/new/?partner=39734273&token=abcdEFGH",
};

let steamSeq = 76_561_198_100_000_000n;
let offerSeq = 7_000_000_000;
export const nextOfferId = () => {
	offerSeq += 1;
	return String(offerSeq);
};
export const assets = (n: number) =>
	Array.from({ length: n }, () => `${nextOfferId()}0`);

/** What the bot sends for a Complete Steam exchange. */
export const botFulfil = (
	orderId: string,
	tradeOfferId: string,
	keys: string[],
	extra: Partial<FulfilInput> = {}
): FulfilInput => ({
	assetIds: keys,
	orderId,
	receivedAt: new Date(),
	source: "bot",
	tradeId: `9${tradeOfferId}`,
	tradeOfferId,
	tradeStatus: 3,
	...extra,
});

export async function makeUser(fields: Record<string, unknown> = {}) {
	steamSeq += 1n;
	const userId = new ObjectId();
	await ProfileModel.create({
		name: `payer${steamSeq}`,
		steamId: String(steamSeq),
		tradeUrl: ownTradeUrl(String(steamSeq)),
		userId,
		...fields,
	});
	return { steamId: String(steamSeq), userId };
}

export const profileOf = (userId: mongoose.Types.ObjectId) =>
	ProfileModel.findOne({ userId }).lean<{ plusUntil?: Date }>();

/** Create + claim an order the way the bot does; returns ids. */
export async function acceptedOrder(months = 1) {
	const user = await makeUser();
	const { order } = await createOrder(user.userId, { months }, config);
	const tradeOfferId = nextOfferId();
	const match = await matchOrder(user.steamId, order.code);
	expect(match.ok).toBe(true);
	await claimOrder({
		orderId: order.id,
		partner: user.steamId,
		tradeOfferId,
	});
	return { order, tradeOfferId, user };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A clean database before, and a closed connection after, each test file. */
export function registerTradebotSuite(): void {
	beforeAll(async () => {
		await mongoose.connect(DB_URL);
		await resetTestDatabase();
		const models = [
			DonationModel,
			KeyPaymentModel,
			KeyPaymentOrderModel,
			KeyTradeOfferModel,
			NotificationModel,
			PaymentOrderModel,
			ProfileModel,
			TradeBotHeartbeatModel,
			TradeBotNonceModel,
		];
		for (let attempt = 0; ; attempt += 1) {
			try {
				// biome-ignore lint/performance/noAwaitInLoops: retry loop
				await Promise.all(models.map((m) => m.init()));
				break;
			} catch (error) {
				if (attempt > 20) {
					throw error;
				}
				await sleep(500);
			}
		}
	}, 60_000);

	afterAll(async () => {
		await clearTestDatabase();
		await mongoose.disconnect();
	});
}
