// The one-time job for looks that hours gave (#438, ./playtime-looks.ts): every
// player who had the hours keeps the look, once, and it never becomes a copy
// that could be sold. One that was paid for does.
// Requires the local replica set: bun test apps/server/src/services/flair
import { beforeEach, describe, expect, test } from "bun:test";
import { findFlairItem, flairPriceCents } from "@hype/contracts/flair-catalog";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import {
	FlairUnlockModel,
	InventoryItemModel,
	mongoose,
	ServerPlaytimeModel,
	StoreItemModel,
} from "@hype/db";

import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { ensureSiteItems } from "../inventory/site-items";
import {
	itemiseEarnedFlair,
	itemiseFlairUnlocks,
} from "../inventory/site-unlocks";
import { isFlairLocked } from "../market/tradable";
import { equipFlair } from "./flair";
import { ownedFlairIds, ownsFlair } from "./ownership";
import {
	givePlaytimeLooksOnce,
	HOURS_OF_LOOK,
	PLAYTIME_LOOKS_ID,
} from "./playtime-looks";

setupTestDb("flair-playtime-looks");

const HOUR = 3600;
const RECENT = new Date("2026-12-20T00:00:00Z");
const LONG_AGO = new Date("2024-01-01T00:00:00Z");

const markers = () =>
	mongoose.connection.collection<{ _id: string }>("data_migrations");

beforeEach(async () => {
	await Promise.all([
		FlairUnlockModel.deleteMany({}),
		ServerPlaytimeModel.deleteMany({}),
		markers().deleteOne({ _id: PLAYTIME_LOOKS_ID }),
	]);
});

async function player(hours: number, lastPlayedAt = RECENT) {
	const userId = await makeUser({}, { lastPlayedAt });
	const steamId = (await profileOf(userId))?.steamId ?? "";
	await ServerPlaytimeModel.create({ steamId, total: hours * HOUR, userId });
	return { steamId, userId };
}

const looksOf = async (steamId: string) =>
	(await FlairUnlockModel.find({ steamId }).lean<{ itemId: string }[]>()).map(
		(row) => row.itemId
	);

test("every look that hours gave is sold now, at its quality's price", () => {
	for (const id of Object.keys(HOURS_OF_LOOK)) {
		const item = findFlairItem(id);
		expect(item?.source.kind).toBe("shop");
		expect(item && flairPriceCents(item)).toBeGreaterThan(0);
	}
});

describe("givePlaytimeLooksOnce", () => {
	test("gives the looks up to the hours played, once", async () => {
		const some = await player(26);
		const few = await player(9);
		const all = await player(1000);
		expect(await givePlaytimeLooksOnce()).toEqual({ given: 11, players: 2 });
		expect((await looksOf(some.steamId)).sort()).toEqual([
			"frame-dashed",
			"hat-sprout",
		]);
		expect(await looksOf(few.steamId)).toEqual([]);
		expect(await looksOf(all.steamId)).toHaveLength(9);
		// The marker: hours played later give nothing.
		const later = await player(100);
		expect(await givePlaytimeLooksOnce()).toBeNull();
		expect(await looksOf(later.steamId)).toEqual([]);
	});

	test("an account nobody used since then gets nothing", async () => {
		const { steamId } = await player(500, LONG_AGO);
		expect(await givePlaytimeLooksOnce()).toEqual({ given: 0, players: 0 });
		expect(await looksOf(steamId)).toEqual([]);
	});

	test("a second run after a stop gives nothing twice", async () => {
		const { steamId } = await player(12);
		await givePlaytimeLooksOnce();
		// As if the first run had stopped before its marker.
		await markers().deleteOne({ _id: PLAYTIME_LOOKS_ID });
		expect(await givePlaytimeLooksOnce()).toEqual({ given: 0, players: 1 });
		expect(await looksOf(steamId)).toEqual(["hat-sprout"]);
	});
});

describe("a look that hours gave", () => {
	const copiesOf = async (userId: Awaited<ReturnType<typeof makeUser>>) => {
		const item = await StoreItemModel.findOne({
			legacyId: siteItemLegacyId({ id: "hat-sprout", source: "flair" }),
		}).lean();
		expect(isFlairLocked({ function: item?.function })).toBe(false);
		return InventoryItemModel.find({ itemId: item?._id, userId }).lean();
	};

	test("is owned and worn, and never becomes a copy to sell", async () => {
		const { steamId, userId } = await player(12);
		await givePlaytimeLooksOnce();
		await ensureSiteItems();
		await race(3, () => itemiseFlairUnlocks());
		expect(await itemiseFlairUnlocks(steamId)).toBe(0);
		expect(await itemiseEarnedFlair({ steamId, userId }, "hat-sprout")).toBe(
			false
		);
		expect(await copiesOf(userId)).toHaveLength(0);
		expect(await ownsFlair(steamId, "hat-sprout")).toBe(true);
		const { ids, kept } = await ownedFlairIds(steamId);
		expect([...ids]).toEqual(["hat-sprout"]);
		expect(kept).toEqual(["hat-sprout"]);
		await equipFlair(steamId, "hat", "hat-sprout");
		expect((await profileOf(userId))?.flair?.hat).toBe("hat-sprout");
	});

	test("becomes a copy like any other when it was bought", async () => {
		const { steamId, userId } = await player(0);
		await ensureSiteItems();
		await FlairUnlockModel.create({
			itemId: "hat-sprout",
			priceCents: 3000,
			source: "shop",
			steamId,
		});
		expect(await itemiseFlairUnlocks(steamId)).toBe(1);
		const copies = await copiesOf(userId);
		expect(copies).toHaveLength(1);
		expect(copies[0]?.paidPrice).toBe(3000);
		expect((await ownedFlairIds(steamId)).kept).toEqual([]);
	});
});
