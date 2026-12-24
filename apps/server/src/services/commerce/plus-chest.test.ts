// The monthly Titan+ chest (#371): who gets it, and that nobody gets it twice.
import { beforeAll, describe, expect, test } from "bun:test";

import {
	DonationModel,
	FoundEntryModel,
	InventoryItemModel,
	PLUS_LIFETIME,
	PLUS_MONTH_MS,
	UserModel,
} from "@hype/db";

import { payPlusChests } from "./plus-chest";
import {
	makeItem,
	makeUser,
	type Oid,
	profileOf,
	setupTestDb,
} from "./test-helpers";

const DAY_MS = 86_400_000;
const NOW = new Date("2026-03-01T12:00:00.000Z");
const at = (days: number) => new Date(NOW.getTime() + days * DAY_MS);

let chestId: string;

setupTestDb("plus_chest");

beforeAll(async () => {
	chestId = await makeItem({
		legacyId: 2518,
		name: "Legendary Chest",
		quality: "Legendary",
		type: "Chest",
	});
});

const chestsOf = (userId: Oid) =>
	InventoryItemModel.countDocuments({ itemId: chestId, userId });

/** A member with an account; `months` of Titan+ of their own (0 = trial only). */
async function member({
	months,
	plusUntil,
	user = {},
}: {
	months: number;
	plusUntil: Date;
	user?: Record<string, unknown>;
}): Promise<Oid> {
	const userId = await makeUser({}, { plusUntil });
	const steamId = (await profileOf(userId))?.steamId;
	await UserModel.collection.insertOne({
		_id: userId,
		createdAt: at(-30),
		email: `${steamId}@steam.invalid`,
		emailVerified: false,
		name: "Member",
		steamId,
		updatedAt: at(-30),
		...user,
	});
	if (months > 0) {
		await DonationModel.collection.insertOne({
			amount: 0,
			date: at(-10),
			months,
			steamId,
			userId,
		});
	}
	return userId;
}

describe("monthly Titan+ chest", () => {
	test("one per 31 days while Titan+ runs", async () => {
		const userId = await member({ months: 3, plusUntil: at(80) });
		await payPlusChests(NOW);
		expect(await chestsOf(userId)).toBe(1);
		expect(await FoundEntryModel.countDocuments({ userId })).toBe(1);

		await payPlusChests(at(30));
		expect(await chestsOf(userId)).toBe(1);

		await payPlusChests(new Date(NOW.getTime() + PLUS_MONTH_MS));
		expect(await chestsOf(userId)).toBe(2);

		// Titan+ has ended by now.
		await payPlusChests(at(100));
		expect(await chestsOf(userId)).toBe(2);
	});

	test("runs at the same time pay once", async () => {
		const userId = await member({ months: 1, plusUntil: at(20) });
		await Promise.all([
			payPlusChests(NOW),
			payPlusChests(NOW),
			payPlusChests(NOW),
		]);
		expect(await chestsOf(userId)).toBe(1);
	});

	test("the free trial alone gives none, a payment after it does", async () => {
		const userId = await member({ months: 0, plusUntil: at(6) });
		await payPlusChests(NOW);
		expect(await chestsOf(userId)).toBe(0);
		expect((await profileOf(userId))?.plusChestAt ?? null).toBeNull();

		await DonationModel.collection.insertOne({
			amount: 239,
			date: NOW,
			months: 1,
			userId,
		});
		await payPlusChests(NOW);
		expect(await chestsOf(userId)).toBe(1);
	});

	test("lifetime members get it, banned ones do not", async () => {
		const lifetime = await member({ months: 0, plusUntil: PLUS_LIFETIME });
		const banned = await member({
			months: 1,
			plusUntil: at(20),
			user: { banned: true },
		});
		const banOver = await member({
			months: 1,
			plusUntil: at(20),
			user: { banExpires: at(-1), banned: true },
		});
		await payPlusChests(NOW);
		expect(await chestsOf(lifetime)).toBe(1);
		expect(await chestsOf(banned)).toBe(0);
		expect(await chestsOf(banOver)).toBe(1);
	});
});
