// The switches of nine items, set once (#2019, ./switch-item-rules.ts). How a
// plan runs, skips and waits is in switch-items-on.test.ts.
// Requires the local replica set: bun test apps/server/src/services/inventory
import { describe, expect, test } from "bun:test";
import { StoreItemChangeModel, StoreItemModel, UserModel } from "@hype/db";

import { setupHistoryDb } from "../history-test-helpers";
import { ITEM_RULES_PLAN, switchItemRulesOnce } from "./switch-item-rules";

setupHistoryDb();

const LIVE = {
	Badge: { isGiftable: true, isMarketable: true, isTradable: true },
	Display: { isGiftable: true, isMarketable: false, isTradable: true },
};
const OFF = { isGiftable: false, isMarketable: false, isTradable: false };
const ON = { isGiftable: true, isMarketable: true, isTradable: true };

const makeRoot = () =>
	UserModel.create({
		email: "owner@steam.invalid",
		name: "Owner",
		role: "root",
		steamId: "76561198000002019",
	});

/** The nine as they are on the live site before the job. */
const makeNine = () =>
	StoreItemModel.create(
		ITEM_RULES_PLAN.items.map(({ id, name, type }) => ({
			_id: id,
			name,
			price: type in LIVE ? 0 : 67_000,
			quality: "Legendary",
			type,
			...(LIVE[type as keyof typeof LIVE] ?? OFF),
		}))
	);

const switchesOf = async (id?: string) => {
	const doc = await StoreItemModel.findById(id).lean();
	return {
		isGiftable: doc?.isGiftable,
		isMarketable: doc?.isMarketable,
		isTradable: doc?.isTradable,
	};
};

describe("switchItemRulesOnce", () => {
	test("badges and placeholders stay with the player, shop items can move", async () => {
		await makeRoot();
		await makeNine();
		const other = await StoreItemModel.create({
			name: "Credits",
			quality: "Common",
			type: "Badge",
			...ON,
		});

		expect(await switchItemRulesOnce()).toEqual({
			changed: ITEM_RULES_PLAN.items.map((item) => item.name),
			done: true,
			skipped: [],
		});
		for (const { id, type } of ITEM_RULES_PLAN.items) {
			// biome-ignore lint/performance/noAwaitInLoops: nine items in a test
			expect(await switchesOf(id)).toEqual(type in LIVE ? OFF : ON);
		}
		expect(await switchesOf(String(other._id))).toEqual(ON);
		expect(await switchItemRulesOnce()).toBeNull();
	});

	test("the history has only the switches that changed", async () => {
		await makeRoot();
		await makeNine();
		await switchItemRulesOnce();
		const rows = await StoreItemChangeModel.find({}).lean();
		expect(rows).toHaveLength(ITEM_RULES_PLAN.items.length);
		const credits = ITEM_RULES_PLAN.items.find((i) => i.name === "Credits");
		const row = rows.find((r) => String(r.itemId) === credits?.id);
		expect(row?.reason).toBe(ITEM_RULES_PLAN.reason);
		expect<unknown>(row?.changes).toEqual([
			{ after: false, before: true, field: "isGiftable" },
			{ after: false, before: true, field: "isTradable" },
		]);
	});

	test("an item with a switch off already is left alone", async () => {
		await makeRoot();
		await makeNine();
		const [badge] = ITEM_RULES_PLAN.items;
		await StoreItemModel.updateOne(
			{ _id: badge?.id },
			{ $set: { isTradable: false } }
		);
		const report = await switchItemRulesOnce();
		expect(report?.skipped).toEqual([
			{ name: String(badge?.name), why: "a switch is off already" },
		]);
		expect(await switchesOf(badge?.id)).toEqual({ ...ON, isTradable: false });
	});
});
