// Wardrobe unlocks: exact spend with the item named in the ledger, owned items
// never charged twice, insufficient credits write nothing, concurrent unlocks
// of one item spend once, and idempotent replays.
import { describe, expect, test } from "bun:test";
import { isLookalike } from "@hype/contracts/pose-lookalikes";
import { priceCents, WARDROBE } from "@hype/contracts/wardrobe";
import { LedgerEntryModel, ProfileModel, WardrobeUnlockModel } from "@hype/db";

import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { equipWardrobe, takeOffLostWardrobe } from "./equip";
import { getWardrobe, unlockItem, unlockReason } from "./wardrobe";

setupTestDb("wardrobe");

const key = () => crypto.randomUUID();
const STANCE = "stance-1"; // $18
const UNUSUAL = "unusual-burning-flames"; // $360
const ON_SALE = WARDROBE.filter(({ id }) => !isLookalike(id));
const LOOKALIKE = "avatar-laugh";

describe("unlock", () => {
	test("spends exactly the price, owns the item and names it in the ledger", async () => {
		const userId = await makeUser({ credits: 5000 });
		const res = await unlockItem(userId, STANCE, key());
		expect(res).toMatchObject({
			credits: 3200,
			itemId: STANCE,
			priceCents: 1800,
			replayed: false,
		});
		expect((await profileOf(userId))?.credits).toBe(3200);
		const rows = await WardrobeUnlockModel.find({ userId }).lean();
		expect(rows.map((r) => [r.itemId, r.priceCents])).toEqual([[STANCE, 1800]]);
		const ledger = await LedgerEntryModel.find({ userId }).lean();
		expect(ledger).toHaveLength(1);
		expect(ledger[0]).toMatchObject({
			currency: "credits",
			delta: -1800,
			reason: "wardrobe.unlock:stance-1",
			refId: res.unlockId,
			refType: "WardrobeUnlock",
		});
		expect((await getWardrobe(userId)).owned).toEqual([STANCE]);
	});

	test("every item costs its catalogue price", async () => {
		const userId = await makeUser({
			credits: ON_SALE.reduce((sum, item) => sum + priceCents(item), 0),
		});
		for (const item of ON_SALE) {
			// biome-ignore lint/performance/noAwaitInLoops: one balance, checked after each unlock
			const before = (await profileOf(userId))?.credits ?? 0;
			await unlockItem(userId, item.id, key());
			expect(before - ((await profileOf(userId))?.credits ?? 0)).toBe(
				priceCents(item)
			);
		}
		expect((await getWardrobe(userId)).owned).toEqual(ON_SALE.map((i) => i.id));
	});

	test("a pose not sold any more: nobody buys it, who owns it wears it", async () => {
		const userId = await makeUser({ credits: 100_000 });
		await expect(unlockItem(userId, LOOKALIKE, key())).rejects.toMatchObject({
			code: "NOT_SOLD",
			status: 409,
		});
		expect((await profileOf(userId))?.credits).toBe(100_000);
		await WardrobeUnlockModel.create({
			itemId: LOOKALIKE,
			priceCents: 15_000,
			requestId: key(),
			userId,
		});
		expect(await equipWardrobe(userId, "avatar", LOOKALIKE)).toEqual({
			equipped: { avatar: LOOKALIKE },
		});
		const mine = await getWardrobe(userId);
		expect(mine.owned).toEqual([LOOKALIKE]);
		expect(mine.items.some(({ id }) => id === LOOKALIKE)).toBe(true);
	});

	test("a second unlock of an owned item answers ALREADY_OWNED and spends nothing", async () => {
		const userId = await makeUser({ credits: 5000 });
		await unlockItem(userId, STANCE, key());
		await expect(unlockItem(userId, STANCE, key())).rejects.toMatchObject({
			code: "ALREADY_OWNED",
			status: 409,
		});
		expect((await profileOf(userId))?.credits).toBe(3200);
		expect(await WardrobeUnlockModel.countDocuments({ userId })).toBe(1);
		expect(await LedgerEntryModel.countDocuments({ userId })).toBe(1);
	});

	test("a retry with the same request id replays the unlock", async () => {
		const userId = await makeUser({ credits: 5000 });
		const k = key();
		const first = await unlockItem(userId, STANCE, k);
		const again = await unlockItem(userId, STANCE, k);
		expect(again).toMatchObject({
			credits: 3200,
			replayed: true,
			unlockId: first.unlockId,
		});
		expect((await profileOf(userId))?.credits).toBe(3200);
	});

	test("insufficient credits spend nothing and write nothing", async () => {
		const userId = await makeUser({ credits: 1799 });
		await expect(unlockItem(userId, STANCE, key())).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect((await profileOf(userId))?.credits).toBe(1799);
		expect(await WardrobeUnlockModel.countDocuments({ userId })).toBe(0);
		expect(await LedgerEntryModel.countDocuments({ userId })).toBe(0);
	});

	test("two concurrent unlocks of the same item spend once", async () => {
		const userId = await makeUser({ credits: 100_000 });
		const { ok, failed } = await race(2, () =>
			unlockItem(userId, UNUSUAL, key())
		);
		expect(ok).toHaveLength(1);
		expect(failed).toHaveLength(1);
		expect(failed[0]).toMatchObject({ code: "ALREADY_OWNED" });
		expect((await profileOf(userId))?.credits).toBe(100_000 - 36_000);
		expect(await WardrobeUnlockModel.countDocuments({ userId })).toBe(1);
		expect(
			await LedgerEntryModel.countDocuments({
				reason: unlockReason(UNUSUAL),
				userId,
			})
		).toBe(1);
	});

	test("many concurrent unlocks of one item still spend once", async () => {
		const userId = await makeUser({ credits: 100_000 });
		const { ok } = await race(8, () => unlockItem(userId, STANCE, key()));
		expect(ok).toHaveLength(1);
		expect((await profileOf(userId))?.credits).toBe(100_000 - 1800);
	});

	test("the same request sent twice at once spends once", async () => {
		const userId = await makeUser({ credits: 5000 });
		const k = key();
		const { ok } = await race(2, () => unlockItem(userId, STANCE, k));
		expect(ok.map((r) => r.replayed).sort()).toEqual([false, true]);
		expect((await profileOf(userId))?.credits).toBe(3200);
	});

	test("an unknown item is ITEM_NOT_FOUND and spends nothing", async () => {
		const userId = await makeUser({ credits: 5000 });
		await expect(unlockItem(userId, "stance-99", key())).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
			status: 404,
		});
		expect((await profileOf(userId))?.credits).toBe(5000);
	});
});

describe("wearing", () => {
	const TAUNT = "taunt-kazotsky";

	test("a taunt takes the stance off, an effect stays; null takes one off", async () => {
		const userId = await makeUser({ credits: 100_000 });
		for (const id of [STANCE, TAUNT, UNUSUAL]) {
			// biome-ignore lint/performance/noAwaitInLoops: one balance, one unlock at a time
			await unlockItem(userId, id, key());
		}
		await equipWardrobe(userId, "stance", STANCE);
		expect(await equipWardrobe(userId, "unusual", UNUSUAL)).toEqual({
			equipped: { stance: STANCE, unusual: UNUSUAL },
		});
		expect(await equipWardrobe(userId, "taunt", TAUNT)).toEqual({
			equipped: { taunt: TAUNT, unusual: UNUSUAL },
		});
		expect(await equipWardrobe(userId, "taunt", null)).toEqual({
			equipped: { unusual: UNUSUAL },
		});
		expect((await getWardrobe(userId)).equipped).toEqual({ unusual: UNUSUAL });
	});

	test("an unknown item is ITEM_NOT_FOUND", async () => {
		const userId = await makeUser();
		await expect(
			equipWardrobe(userId, "stance", "stance-99")
		).rejects.toMatchObject({ code: "ITEM_NOT_FOUND" });
	});

	test("an item whose last copy left comes off, the rest stays on", async () => {
		const userId = await makeUser({ credits: 5000 });
		await unlockItem(userId, STANCE, key());
		await ProfileModel.updateOne(
			{ userId },
			{ $set: { wardrobe: { stance: STANCE, unusual: UNUSUAL } } }
		);
		expect(await takeOffLostWardrobe(userId)).toBe(1);
		expect((await getWardrobe(userId)).equipped).toEqual({ stance: STANCE });
	});
});

describe("catalogue", () => {
	test("signed out: the catalogue only", async () => {
		const res = await getWardrobe(null);
		expect(res.owned).toBeNull();
		expect(res.equipped).toEqual({});
		expect(res.items.map((i) => i.id)).toEqual(WARDROBE.map((i) => i.id));
		expect(res.items.find((i) => i.id === UNUSUAL)).toMatchObject({
			kind: "unusual",
			priceCents: 36_000,
		});
	});
});
