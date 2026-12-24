// The one-time job of the Poses price (#1968, ./poses-price.ts): the new price
// on the shop items, and $90 back once for each avatar bought at $150.
// Requires the local replica set: bun test apps/server/src/services/wardrobe
import { beforeEach, describe, expect, test } from "bun:test";
import {
	mongoose,
	NotificationModel,
	ShopPurchaseModel,
	StoreItemChangeModel,
	StoreItemModel,
	UserModel,
	WardrobeUnlockModel,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import {
	ledgerOf,
	makeItem,
	makeUser,
	type Oid,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { POSE_PRICE_REASON, PRICE_BACK, settlePosePrices } from "./poses-price";

setupTestDb("poses-price");
beforeEach(clearTestDatabase);

const HOUR = 60 * 60_000;
const later = () => new Date(Date.now() + 2 * HOUR);

const makeRoot = () =>
	UserModel.create({
		email: "owner@steam.invalid",
		name: "Owner",
		role: "root",
		steamId: "76561198000001968",
	});

const makeLook = (id: string, price: number, description: string) =>
	makeItem({
		description,
		function: `Site_Wardrobe:${id}`,
		name: id,
		price,
		type: "Site Look",
	});

const unlock = (userId: Oid, itemId: string, priceCents: number) =>
	WardrobeUnlockModel.create({ itemId, priceCents, userId });

let request = 0;
const buy = (
	userId: Oid,
	lines: { id: string; price: number }[],
	recipientId?: Oid
) => {
	request += 1;
	return ShopPurchaseModel.create({
		currency: "credits",
		items: lines.map(({ id, price }) => ({
			itemId: new mongoose.Types.ObjectId(id),
			name: "Look",
			price,
			quality: "Rare",
		})),
		kind: "cart",
		recipientId,
		requestId: `pose-price-${request}`,
		total: lines.reduce((sum, line) => sum + line.price, 0),
		userId,
	});
};

const creditsOf = async (userId: Oid) => (await profileOf(userId))?.credits;

describe("settlePosePrices", () => {
	test("sets the price and the words of the shop items, with history", async () => {
		await makeRoot();
		const laugh = await makeLook(
			"avatar-laugh",
			15_000,
			"Animated avatar. Ha."
		);
		const edited = await makeLook("avatar-cheer", 12_000, "Own words.");
		const stance = await makeLook("stance-1", 1800, "Stance. Rests.");

		expect(await settlePosePrices()).toEqual({
			backCents: 0,
			done: false,
			paidBack: 0,
			priced: 1,
		});
		const look = async (id: string) => {
			const doc = await StoreItemModel.findById(id).lean();
			return [doc?.price, doc?.description];
		};
		expect(await look(laugh)).toEqual([6000, "Moving pose. Ha."]);
		// A price staff set stays theirs.
		expect(await look(edited)).toEqual([12_000, "Own words."]);
		expect(await look(stance)).toEqual([1800, "Still pose. Rests."]);
		const rows = await StoreItemChangeModel.find({}).lean();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			changes: [{ after: 6000, before: 15_000, field: "price" }],
			reason: POSE_PRICE_REASON,
		});
	});

	test("pays each $150 purchase back once, to who paid", async () => {
		await makeRoot();
		const laugh = await makeLook("avatar-laugh", 15_000, "");
		const taunt = await makeLook("taunt-kazotsky", 15_000, "");
		const [inLoadout, inShop, giver, friend, cheaper] = await Promise.all(
			Array.from({ length: 5 }, () => makeUser())
		);
		if (!(inLoadout && inShop && giver && friend && cheaper)) {
			throw new Error("no players");
		}
		await unlock(inLoadout, "avatar-laugh", 15_000);
		// Two copies and something else that cost the same.
		await buy(inShop, [
			{ id: laugh, price: 15_000 },
			{ id: taunt, price: 15_000 },
			{ id: laugh, price: 15_000 },
		]);
		await buy(giver, [{ id: laugh, price: 15_000 }], friend);
		await unlock(cheaper, "avatar-laugh", 6000);
		await buy(cheaper, [{ id: laugh, price: 6000 }]);

		// Two servers at once.
		const { ok, failed } = await race(2, () => settlePosePrices());
		expect(failed.length).toBeLessThan(2);
		expect(ok.reduce((sum, report) => sum + (report?.paidBack ?? 0), 0)).toBe(
			4
		);
		await settlePosePrices();

		expect(await creditsOf(inLoadout)).toBe(9000);
		expect(await creditsOf(inShop)).toBe(18_000);
		expect(await creditsOf(giver)).toBe(9000);
		expect(await creditsOf(friend)).toBe(0);
		expect(await creditsOf(cheaper)).toBe(0);
		expect(await ledgerOf(inShop, PRICE_BACK)).toHaveLength(2);
		expect(await NotificationModel.countDocuments({ type: PRICE_BACK })).toBe(
			4
		);
	});

	test("looks again until an hour has passed with nothing to pay", async () => {
		await makeRoot();
		await makeLook("avatar-laugh", 15_000, "");
		const late = await makeUser();
		expect(await settlePosePrices()).toMatchObject({ done: false });
		// Sold by a server that still had the old price.
		await unlock(late, "avatar-laugh", 15_000);
		expect(await settlePosePrices(later())).toMatchObject({
			backCents: 9000,
			done: false,
			paidBack: 1,
		});
		expect(await settlePosePrices(later())).toMatchObject({
			done: true,
			paidBack: 0,
		});
		expect(await settlePosePrices(later())).toBeNull();
		expect(await creditsOf(late)).toBe(9000);
	});

	test("waits for a staff account to name", async () => {
		const id = await makeLook("avatar-laugh", 15_000, "");
		const buyer = await makeUser();
		await unlock(buyer, "avatar-laugh", 15_000);
		expect(await settlePosePrices(later())).toMatchObject({
			done: false,
			paidBack: 0,
		});
		expect((await StoreItemModel.findById(id).lean())?.price).toBe(15_000);
		expect(await creditsOf(buyer)).toBe(0);
	});
});
