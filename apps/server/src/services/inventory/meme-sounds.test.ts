// Meme sounds (#1267): CC0 Medic Calls and Battle Cries that go on sale only
// once their file is on FastDL, that the game offers for download, and whose
// sources are credited next to the list.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ITEM_FUNCTION_FORMATS } from "@hype/contracts/staff-item-kinds";
import { StoreItemModel } from "@hype/db";
import { shopCatalogFilter } from "../commerce/items";
import { RELEASED_CARDS } from "./card-series";
import { setupInventoryDatabase } from "./inventory.fixtures";
import {
	ensureMemeSoundItems,
	fastDlUrl,
	MEME_SOUND_FIRST_ID,
	MEME_SOUND_ITEMS,
	onFastDl,
} from "./meme-sounds";
import { RELEASED_ITEMS } from "./released-items";

setupInventoryDatabase();

const ROOT = join(import.meta.dir, "..", "..", "..", "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const filePath = (item: (typeof MEME_SOUND_ITEMS)[number]) =>
	`sound/Titan2.1/Content/Items/${item.type === "Medic Cry" ? 7 : 6}/${item.function}.mp3`;

/** A FastDL that has only `present` (file names without folder). */
const fakeFastDl =
	(present: string[], calls: string[] = []) =>
	(url: string) => {
		calls.push(url);
		const ok = present.some((name) => url.endsWith(`/${name}.mp3.bz2`));
		return Promise.resolve(new Response(null, { status: ok ? 200 : 404 }));
	};

describe("meme sounds (#1267)", () => {
	test("each item is a priced Medic Call or Battle Cry with its own legacy id", () => {
		const ids = MEME_SOUND_ITEMS.map((i) => i.legacyId);
		expect(new Set(ids).size).toBe(ids.length);
		expect(Math.min(...ids)).toBe(MEME_SOUND_FIRST_ID);
		const taken = new Set([
			...RELEASED_CARDS.map((c) => c.legacyId),
			...RELEASED_ITEMS.map((i) => i.legacyId),
		]);
		const sound = ITEM_FUNCTION_FORMATS.sound as RegExp;
		for (const item of MEME_SOUND_ITEMS) {
			expect(taken.has(item.legacyId)).toBe(false);
			expect(item.price).toBeGreaterThan(0);
			expect(sound.test(item.function)).toBe(true);
			expect(item.function.startsWith("meme_")).toBe(true);
			const prefix =
				item.type === "Medic Cry" ? "Medic Call: " : "Battle Cry: ";
			expect(item.name.startsWith(prefix)).toBe(true);
		}
		expect(MEME_SOUND_ITEMS.filter((i) => i.type === "Medic Cry")).toHaveLength(
			3
		);
		expect(
			MEME_SOUND_ITEMS.filter((i) => i.type === "Battle Call")
		).toHaveLength(3);
	});

	test("the FastDL file is the packed sound the game plays", () => {
		const huh = MEME_SOUND_ITEMS.find((i) => i.function === "meme_huh");
		const horn = MEME_SOUND_ITEMS.find((i) => i.function === "meme_airhorn");
		expect(huh && fastDlUrl(huh)).toBe(
			"https://zeus.titan.tf/tf/sound/Titan2.1/Content/Items/7/meme_huh.mp3.bz2"
		);
		expect(horn && fastDlUrl(horn)).toBe(
			"https://zeus.titan.tf/tf/sound/Titan2.1/Content/Items/6/meme_airhorn.mp3.bz2"
		);
	});

	test("titan-effects offers every file for download and the credits name each one", () => {
		const voice = read(
			"game/tf/addons/sourcemod/scripting/titan-effects/voice.sp"
		);
		const credits = read("game/custom/meme-sounds/CREDITS.md");
		for (const item of MEME_SOUND_ITEMS) {
			expect(voice).toContain(`"${filePath(item)}"`);
			expect(credits).toContain(filePath(item));
		}
		expect(credits).toContain("CC0");
	});

	test("a failed or missing FastDL file keeps the item off sale", async () => {
		const failing = () => Promise.reject(new Error("offline"));
		expect(await onFastDl(MEME_SOUND_ITEMS, failing)).toEqual([]);
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, fakeFastDl([]))).toBe(
			0
		);
		expect(
			await StoreItemModel.countDocuments({ legacyId: MEME_SOUND_FIRST_ID })
		).toBe(0);
	});

	test("ensure adds the items whose file is on FastDL once, then asks FastDL nothing", async () => {
		const calls: string[] = [];
		const fetcher = fakeFastDl(["meme_huh", "meme_bonk"], calls);
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, fetcher)).toBe(2);
		const huh = await StoreItemModel.findOne({ function: "meme_huh" }).lean();
		expect(huh?.type).toBe("Medic Cry");
		expect(huh?.name).toBe("Medic Call: Huh?");
		expect(
			await StoreItemModel.countDocuments({
				...shopCatalogFilter,
				function: { $in: ["meme_huh", "meme_bonk"] },
			})
		).toBe(2);
		const all = fakeFastDl(
			MEME_SOUND_ITEMS.map((i) => i.function),
			calls
		);
		calls.length = 0;
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, all)).toBe(4);
		expect(calls).toHaveLength(4);
		calls.length = 0;
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, all)).toBe(0);
		expect(calls).toHaveLength(0);
	});
});
