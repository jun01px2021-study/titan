// A gift card for a friend: a ban, a trade ban or a block stops the checkout, and
// one that came after the checkout leaves the paid code with the buyer.
import { describe, expect, test } from "bun:test";
import {
	BlockModel,
	CheckoutIntentModel,
	CouponModel,
	mongoose,
	NotificationModel,
	TradeBanModel,
} from "@hype/db";

import { type PolarCheckoutParams, startCheckout } from "./checkout";
import { handleOrderPaid } from "./polar";
import { makeUser, polarOrder, profileOf, setupTestDb } from "./test-helpers";
import { giveTestTradeBan } from "./testing/trade-standing";

setupTestDb("gift_card_recipient");

const IDS = { giftcard: "prod_gc" };

const tradeBan = async (userId: mongoose.Types.ObjectId) =>
	giveTestTradeBan(userId, (await profileOf(userId))?.steamId ?? "");

/** Fake Polar: records the params and returns a fresh checkout id. */
function fakePolar() {
	const calls: PolarCheckoutParams[] = [];
	const create = (params: PolarCheckoutParams) => {
		calls.push(params);
		const id = `co_${new mongoose.Types.ObjectId().toHexString()}`;
		return Promise.resolve({ id, url: `https://polar.test/${id}` });
	};
	return { calls, create };
}

describe("gift card for a friend", () => {
	test("refused while a ban or a block is in the way", async () => {
		const u = await makeUser();
		const friend = await makeUser();
		const polar = fakePolar();
		const start = () =>
			startCheckout(
				{ recipientId: String(friend), slug: "giftcard", userId: String(u) },
				IDS,
				polar.create
			);
		await tradeBan(friend);
		await expect(start()).rejects.toMatchObject({ code: "PARTNER_BANNED" });
		await TradeBanModel.deleteMany({ userId: friend });
		await tradeBan(u);
		await expect(start()).rejects.toMatchObject({ code: "TRADE_BANNED" });
		await TradeBanModel.deleteMany({ userId: u });
		await BlockModel.create({ blockedId: u, blockerId: friend });
		await expect(start()).rejects.toMatchObject({ code: "BLOCKED" });
		await BlockModel.deleteMany({ blockerId: friend });
		expect(polar.calls).toHaveLength(0);
		await start();
		expect(polar.calls).toHaveLength(1);
	});

	test("a ban between the checkout and the payment leaves the code with the buyer", async () => {
		const u = await makeUser();
		const friend = await makeUser();
		await startCheckout(
			{ recipientId: String(friend), slug: "giftcard", userId: String(u) },
			IDS,
			fakePolar().create
		);
		const intent = await CheckoutIntentModel.findOne({ userId: u }).lean();
		await tradeBan(friend);
		await handleOrderPaid(
			polarOrder(u, {
				checkoutId: intent?.polarCheckoutId,
				product: { metadata: { credits: 1000 }, name: "Gift card" },
				productId: "prod_gc",
			}),
			IDS
		);
		const issued = (recipientId: typeof u) =>
			NotificationModel.countDocuments({
				recipientId,
				type: "giftcard.issued",
			});
		expect(await issued(friend)).toBe(0);
		expect(await issued(u)).toBe(1);
		expect(await CouponModel.countDocuments({ purchasedById: u })).toBe(1);
	});
});
