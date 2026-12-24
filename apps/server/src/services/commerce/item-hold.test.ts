// Which bought copies are on hold (#483): real money always, gems when the
// buyer bought gems in the 72 hours before, credits never.
import { describe, expect, test } from "bun:test";
import { InventoryItemModel, LedgerEntryModel, ProfileModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { gemHoldUntil } from "../market/item-hold";
import { grantPaid } from "./paid-items";
import { buyItem, buyPlusGift } from "./shop";
import { deliverDueOrders } from "./supply/delivery";
import { buySupplyOffer } from "./supply/orders";
import { HOUR, key, makeOffer, ordersOf } from "./supply/supply-fixtures";
import { makeItem, makeUser, type Oid, setupTestDb } from "./test-helpers";

setupTestDb("item-hold");

const HOLD = 72 * HOUR;
/** A test runs well within this. */
const SLACK = 60_000;

const gemsIn = (
	userId: Oid,
	createdAt: Date,
	reason = "exchange.buy",
	delta = 500
) =>
	LedgerEntryModel.create({
		balanceAfter: 500,
		createdAt,
		currency: "gems",
		delta,
		reason,
		userId,
	});

const heldUntil = async (userId: Oid) =>
	(await InventoryItemModel.findOne({ userId }).orFail().lean()).heldUntil;

const expectNear = (date: Date | null | undefined, ms: number) =>
	expect(Math.abs((date?.getTime() ?? 0) - ms)).toBeLessThan(SLACK);

describe("copies bought with real money", () => {
	test("are on hold for 72 hours", async () => {
		const userId = await makeUser();
		const profile = await ProfileModel.findOne({ userId }).orFail().lean();
		const itemId = await makeItem();
		await withTransaction((session) =>
			grantPaid(
				{ id: "ord_hold" },
				{ steamId: profile.steamId, userId },
				itemId,
				1,
				session
			)
		);
		expectNear(await heldUntil(userId), Date.now() + HOLD);
	});
});

describe("copies bought with gems", () => {
	const plusGift = async (gemsBoughtAt?: Date) => {
		const buyer = await makeUser({ gems: 1500 });
		const friend = await makeUser();
		if (gemsBoughtAt) {
			await gemsIn(buyer, gemsBoughtAt);
		}
		const pass = await makeItem({ function: "Item_Plus1", price: 1000 });
		await buyPlusGift(buyer, pass, String(friend), key());
		return await heldUntil(friend);
	};

	test("are on hold after a gem purchase in the last 72 hours", async () => {
		const held = await plusGift(new Date(Date.now() - 71 * HOUR));
		expectNear(held, Date.now() + HOLD);
	});

	test("are free with older gems, or gems that were not bought", async () => {
		expect(await plusGift(new Date(Date.now() - HOLD))).toBeUndefined();
		expect(await plusGift()).toBeUndefined();
	});

	test("a gem purchase counts up to its exact 72 hours", async () => {
		const buyer = await makeUser();
		const at = new Date();
		await gemsIn(buyer, new Date(at.getTime() - HOLD));
		expect(await gemHoldUntil(buyer, at)).toBeUndefined();
		await gemsIn(buyer, new Date(at.getTime() - HOLD + 1));
		expect(await gemHoldUntil(buyer, at)).toEqual(
			new Date(at.getTime() + HOLD)
		);
	});

	test("gems bought by card count like gems bought with TF2 items", async () => {
		const buyer = await makeUser();
		const at = new Date();
		await gemsIn(buyer, at, "exchange.card-gems");
		expect(await gemHoldUntil(buyer, at)).toEqual(
			new Date(at.getTime() + HOLD)
		);
	});

	test("gems won or paid out are no gem purchase", async () => {
		const buyer = await makeUser();
		const at = new Date();
		await gemsIn(buyer, at, "coinflip.win");
		await gemsIn(buyer, at, "exchange.buy", -500);
		expect(await gemHoldUntil(buyer, at)).toBeUndefined();
	});

	test("a supply order is held from the day it was bought, not delivered", async () => {
		const buyer = await makeUser({ gems: 500 });
		await gemsIn(buyer, new Date(Date.now() - HOUR));
		const offerId = await makeOffer({ currency: "gems", price: 100 });
		await buySupplyOffer(
			buyer,
			offerId,
			{ currency: "gems", price: 100 },
			key()
		);
		await deliverDueOrders(new Date(Date.now() + 25 * HOUR));
		const [order] = await ordersOf(buyer);
		const orderedAt = order?.orderedAt?.getTime() ?? 0;
		expect((await heldUntil(buyer))?.getTime()).toBe(orderedAt + HOLD);
	});
});

test("copies bought with credits are never on hold", async () => {
	const buyer = await makeUser({ credits: 5000 });
	await gemsIn(buyer, new Date());
	await buyItem(buyer, await makeItem(), key());
	expect(await heldUntil(buyer)).toBeUndefined();
});
