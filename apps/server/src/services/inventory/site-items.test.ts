// Site items (#933, #1335): the website looks sold for credits are ordinary
// shop items. The ensure job lists each once, holding a copy is owning the
// look, the last copy leaving takes it off, and an unlock bought before
// becomes one copy at the price paid, once.
import { describe, expect, test } from "bun:test";
import {
	FLAIR,
	findFlairItem,
	flairTradeable,
	SITE_THEME_FLAIR,
	THEME_FLAIR,
} from "@hype/contracts/flair-catalog";
import { isLookalike } from "@hype/contracts/pose-lookalikes";
import {
	SITE_FLAIR_IDS,
	SITE_ITEM_TYPE,
	SITE_LOOK_TYPES,
	SITE_THEME_TYPE,
	SITE_WARDROBE_IDS,
	siteItemLegacyId,
	WEBSITE_THEME_TYPE,
} from "@hype/contracts/site-items";
import { siteKindOf } from "@hype/contracts/site-look-kinds";
import {
	FlairUnlockModel,
	InventoryItemModel,
	StoreItemModel,
	WardrobeUnlockModel,
} from "@hype/db";

import { listCatalog } from "../commerce/catalog";
import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { buyFlair } from "../flair/buy";
import { equipFlair, getMyFlair } from "../flair/flair";
import { ownsFlair } from "../flair/ownership";
import { ownedItemIds, unlockItem } from "../wardrobe/wardrobe";
import { grantItems, sellItem } from "./items";
import { ensureSiteItems, siteItemDefs } from "./site-items";
import { itemiseFlairUnlocks, itemiseWardrobeUnlocks } from "./site-unlocks";

setupTestDb("site-items");

const HAT = "hat-party";
const HAT_PRICE = 3000;
const STANCE = "stance-1";
const NOW = new Date("2026-12-24T12:00:00Z");
/** Earned, never sold: in the catalogue, not in the shop (#1506, #438). */
const EARNED = new Set(
	SITE_FLAIR_IDS.filter((id) => {
		const item = findFlairItem(id);
		return item !== undefined && !flairTradeable(item);
	}).map((id) => siteItemLegacyId({ id, source: "flair" }))
);
/** Poses that look the same as another one: not sold any more (#1968). */
const LOOKALIKES = SITE_WARDROBE_IDS.filter(isLookalike);
/** Still a surprise at NOW: later birthday hats, event looks nobody has. */
const SECRET = FLAIR.filter(
	(item) => item.event !== undefined || (item.birthday ?? 0) > 2026
);

const legacyIdsOf = (items: readonly { id: string }[]) =>
	new Set(items.map(({ id }) => siteItemLegacyId({ id, source: "flair" })));

/** Whole looks of the profile (#1616) and of the website (#1784). */
const THEMES = legacyIdsOf(THEME_FLAIR);
const SITE_THEMES = legacyIdsOf(SITE_THEME_FLAIR);

/** The stored type a look has to have: whole looks have their own. */
function typeOf(legacyId: number): string {
	if (THEMES.has(legacyId)) {
		return SITE_THEME_TYPE;
	}
	return SITE_THEMES.has(legacyId) ? WEBSITE_THEME_TYPE : SITE_ITEM_TYPE;
}

async function player(credits = 0) {
	const userId = await makeUser({ credits });
	const steamId = (await profileOf(userId))?.steamId ?? "";
	return { steamId, userId };
}

const storeItem = async (id: string, source: "flair" | "wardrobe") => {
	const doc = await StoreItemModel.findOne({
		legacyId: siteItemLegacyId({ id, source }),
	}).lean();
	if (!doc) {
		throw new Error(`${id} is not in the catalogue`);
	}
	return doc;
};

const copies = async (
	p: Awaited<ReturnType<typeof player>>,
	id: string,
	source: "flair" | "wardrobe"
) =>
	InventoryItemModel.find({
		itemId: (await storeItem(id, source))._id,
		userId: p.userId,
	}).lean();

describe("the catalogue", () => {
	test("every look has a definition of the shop's own type, priced unless earned", () => {
		const defs = siteItemDefs();
		expect(defs).toHaveLength(SITE_FLAIR_IDS.length + SITE_WARDROBE_IDS.length);
		for (const def of defs) {
			expect(def.type).toBe(typeOf(def.legacyId));
			expect(def.price > 0).toBe(!EARNED.has(def.legacyId));
			expect(def.locked ?? false).toBe(EARNED.has(def.legacyId));
			expect(def.name.length).toBeGreaterThan(0);
			expect(def.description.length).toBeGreaterThan(0);
		}
	});

	// Without this a new kind of look is in no filter of the site (#1781).
	test("every look's type and kind is in the site's one shared list", () => {
		for (const def of siteItemDefs()) {
			expect(SITE_LOOK_TYPES).toContain(def.type);
			expect({ kind: siteKindOf(def), name: def.name }).not.toEqual({
				kind: null,
				name: def.name,
			});
		}
	});

	test("lists each once", async () => {
		expect(await ensureSiteItems(NOW)).toBe(
			SITE_FLAIR_IDS.length + SITE_WARDROBE_IDS.length - SECRET.length
		);
		expect(await ensureSiteItems(NOW)).toBe(0);
		const query = { limit: 100, order: 1, page: 1, search: "" };
		const all = await listCatalog({ ...query, category: SITE_ITEM_TYPE });
		expect(all.total).toBe(
			SITE_FLAIR_IDS.length +
				SITE_WARDROBE_IDS.length -
				EARNED.size -
				LOOKALIKES.length
		);
		// Themes are a kind of it (#1781); their old category still lists them.
		const themes = await listCatalog({
			...query,
			category: SITE_ITEM_TYPE,
			kind: "theme",
		});
		expect(themes.total).toBe(THEMES.size);
		const old = await listCatalog({ ...query, category: SITE_THEME_TYPE });
		expect(old.total).toBe(THEMES.size);
		const website = await listCatalog({
			...query,
			category: SITE_ITEM_TYPE,
			kind: "siteTheme",
		});
		expect(website.total).toBe(SITE_THEMES.size);
		const hats = await listCatalog({
			...query,
			category: SITE_ITEM_TYPE,
			kind: "hat",
		});
		expect(hats.total).toBe(
			FLAIR.filter((item) => item.kind === "hat" && flairTradeable(item)).length
		);
	});
});

describe("owning a look", () => {
	test("a copy lets the player wear it, and selling it takes it off", async () => {
		await ensureSiteItems();
		const p = await player();
		await expect(equipFlair(p.steamId, "hat", HAT)).rejects.toThrow();
		const { _id } = await storeItem(HAT, "flair");
		const [first, second] = await grantItems(p, _id, 2, undefined, {
			cause: { origin: "shop" },
			paidPrice: HAT_PRICE,
		});
		expect((await getMyFlair(p.steamId)).owned).toContain(HAT);
		await equipFlair(p.steamId, "hat", HAT);
		await sellItem(p, first ?? "");
		expect((await profileOf(p.userId))?.flair?.hat).toBe(HAT);
		await sellItem(p, second ?? "");
		expect((await profileOf(p.userId))?.flair?.hat).toBeUndefined();
		expect(await ownsFlair(p.steamId, HAT)).toBe(false);
	});

	test("a theme sold or traded away gives the player's own look back", async () => {
		await ensureSiteItems();
		const p = await player();
		await FlairUnlockModel.create({ itemId: "hat-crown", steamId: p.steamId });
		await FlairUnlockModel.create({
			itemId: "frame-laurel",
			steamId: p.steamId,
		});
		await equipFlair(p.steamId, "hat", "hat-crown");
		await equipFlair(p.steamId, "frame", "frame-laurel");
		await expect(
			equipFlair(p.steamId, "theme", "theme-titan")
		).rejects.toMatchObject({ code: "FLAIR_NOT_OWNED" });
		const { _id } = await storeItem("theme-titan", "flair");
		const [copy] = await grantItems(p, _id, 1, undefined, {
			cause: { origin: "shop" },
		});
		await equipFlair(p.steamId, "theme", "theme-titan");
		await equipFlair(p.steamId, "frame", "frame-laurel");
		expect((await getMyFlair(p.steamId)).equipped).toEqual({
			frame: "frame-laurel",
			hat: "hat-crown",
			theme: "theme-titan",
		});
		await sellItem(p, copy ?? "");
		const stored = (await profileOf(p.userId))?.flair;
		expect(stored?.theme).toBeUndefined();
		expect(stored?.themeOver).toBeUndefined();
		expect((await getMyFlair(p.steamId)).equipped).toEqual({
			frame: "frame-laurel",
			hat: "hat-crown",
		});
	});

	test("a site theme sold gives the wearer the normal website back (#1784)", async () => {
		await ensureSiteItems();
		const p = await player();
		const theme = "site-mann-co";
		await expect(
			equipFlair(p.steamId, "siteTheme", theme)
		).rejects.toMatchObject({ code: "FLAIR_NOT_OWNED" });
		const { _id } = await storeItem(theme, "flair");
		const [copy] = await grantItems(p, _id, 1, undefined, {
			cause: { origin: "shop" },
		});
		await equipFlair(p.steamId, "siteTheme", theme);
		expect((await getMyFlair(p.steamId)).equipped).toEqual({
			siteTheme: theme,
		});
		await sellItem(p, copy ?? "");
		expect((await getMyFlair(p.steamId)).equipped).toEqual({});
	});

	test("earned Flair stays on when an item leaves", async () => {
		await ensureSiteItems();
		const p = await player();
		await FlairUnlockModel.create({ itemId: "hat-crown", steamId: p.steamId });
		await equipFlair(p.steamId, "hat", "hat-crown");
		const { _id } = await storeItem(HAT, "flair");
		const [copy] = await grantItems(p, _id, 1, undefined, {
			cause: { origin: "shop" },
		});
		await sellItem(p, copy ?? "");
		expect((await profileOf(p.userId))?.flair?.hat).toBe("hat-crown");
	});
});

describe("looks bought before", () => {
	test("wait, still owned, until the catalogue has the item", async () => {
		// The tests above listed the items; here the ensure job has not run yet.
		await StoreItemModel.deleteMany({ type: SITE_ITEM_TYPE });
		const p = await player(HAT_PRICE);
		await buyFlair(p.steamId, HAT, "req-wait-0001");
		expect(await itemiseFlairUnlocks()).toBe(0);
		expect(await ownsFlair(p.steamId, HAT)).toBe(true);
	});

	test("become one copy at the price paid, however often it runs", async () => {
		const p = await player(HAT_PRICE);
		await buyFlair(p.steamId, HAT, "req-once-0001");
		await equipFlair(p.steamId, "hat", HAT);
		await ensureSiteItems();
		await race(5, () => itemiseFlairUnlocks());
		const rows = await copies(p, HAT, "flair");
		expect(rows).toHaveLength(1);
		expect(rows[0]?.paidPrice).toBe(HAT_PRICE);
		expect(await ownsFlair(p.steamId, HAT)).toBe(true);
		expect((await profileOf(p.userId))?.flair?.hat).toBe(HAT);
	});

	test("a sold copy can be bought again, and an old request only replays", async () => {
		await ensureSiteItems();
		const p = await player(HAT_PRICE * 2);
		await buyFlair(p.steamId, HAT, "req-again-0001");
		await itemiseFlairUnlocks(p.steamId);
		await expect(buyFlair(p.steamId, HAT, "req-again-0002")).rejects.toThrow();
		const [copy] = await copies(p, HAT, "flair");
		await sellItem(p, copy?._id ?? "");
		const replay = await buyFlair(p.steamId, HAT, "req-again-0001");
		expect(replay.replayed).toBe(true);
		const again = await buyFlair(p.steamId, HAT, "req-again-0003");
		expect(again.replayed).toBe(false);
		expect(await ownsFlair(p.steamId, HAT)).toBe(true);
	});

	test("Wardrobe unlocks move the same way", async () => {
		const p = await player(100_000);
		await unlockItem(p.userId, STANCE, "req-stance-0001");
		await ensureSiteItems();
		expect(await itemiseWardrobeUnlocks()).toBe(1);
		expect(await itemiseWardrobeUnlocks()).toBe(0);
		expect(await ownedItemIds(p.userId)).toEqual([STANCE]);
		const [copy] = await copies(p, STANCE, "wardrobe");
		await sellItem(p, copy?._id ?? "");
		expect(await ownedItemIds(p.userId)).toEqual([]);
		await unlockItem(p.userId, STANCE, "req-stance-0002");
		expect(await ownedItemIds(p.userId)).toEqual([STANCE]);
		const rows = await WardrobeUnlockModel.countDocuments({ userId: p.userId });
		expect(rows).toBe(1);
	});
});
