// One sample of every kind of item, asked everywhere (#2019): the item page,
// the pickers (`moveRefusals`), the public catalogue, the shop's buy-back, the
// delete rule and the floor of the item gateway must all close the same ways out.
// Requires the local replica set: bun test apps/server/src/services/market
import { describe, expect, test } from "bun:test";
import type { ItemUseKind } from "@hype/contracts/item-details";
import { isKeepsakeItem, REWARD_TYPES } from "@hype/contracts/item-schema";
import { mongoose, StoreItemModel } from "@hype/db";

import { isSellable, type StoreItemLike } from "../inventory/catalog";
import { defUses } from "../inventory/item-details";
import { GIFTAPULT } from "../inventory/released-items";
import { type CatalogDoc, toCatalogItem } from "../item-catalog/view";
import { moveRefusals } from "./item-refusals";
import { setupMarketDatabase } from "./market.fixtures";
import { assertMayLeave, type LeaveMove } from "./tradable";

setupMarketDatabase();

type Way = Exclude<ItemUseKind, "craft">;

const MOVES = ["trade", "gift", "market"] as const;
const WAYS: readonly Way[] = [...MOVES, "shop", "delete"];

interface Sample {
	/** What nobody can do with it. */
	closed: readonly Way[];
	fields: Record<string, unknown>;
	name: string;
}

const SAMPLES: Sample[] = [
	{ closed: [], fields: {}, name: "plain item" },
	{
		closed: [],
		fields: { type: "Player Title" },
		name: "title without a title key",
	},
	{
		closed: ["shop", "delete"],
		fields: { titleKey: "contributor.5", type: "Player Title" },
		name: "awarded title",
	},
	...REWARD_TYPES.map((type) => ({
		closed: WAYS,
		fields: {
			isGiftable: false,
			isMarketable: false,
			isTradable: false,
			price: 0,
			type,
		},
		name: `${type} that is only earned`,
	})),
	{ closed: ["shop", "delete"], fields: { type: "Badge" }, name: "badge" },
	{ closed: WAYS, fields: { type: "Medal" }, name: "medal" },
	{ closed: WAYS, fields: { type: "Bounty Head" }, name: "bounty head" },
	{ closed: ["shop", "delete"], fields: { type: "Pet" }, name: "pet" },
	{
		closed: MOVES,
		fields: { function: "flair:test", type: "Flair" },
		name: "Flair",
	},
	{
		closed: ["gift", "shop"],
		fields: { function: "Item_Gift25" },
		name: "gift card",
	},
	{
		closed: ["gift", "shop"],
		fields: { function: "Item_GiftPlus" },
		name: "Titan+ pass",
	},
	{
		closed: ["gift", "shop"],
		fields: { function: "Item_EXPPack500" },
		name: "EXP pack",
	},
	{
		closed: ["gift"],
		fields: { function: "Item_Refund" },
		name: "refund ticket",
	},
	{ closed: [], fields: { ...GIFTAPULT }, name: "Giftapult" },
	{
		closed: ["shop"],
		fields: {
			parentId: new mongoose.Types.ObjectId(),
			price: 0,
			quality: "Titanium",
		},
		name: "Titanium variant",
	},
	{
		closed: ["trade"],
		fields: { isTradable: false },
		name: "item with trading switched off",
	},
	{
		closed: ["gift"],
		fields: { isGiftable: false },
		name: "item with giving switched off",
	},
	{
		closed: ["market"],
		fields: { isMarketable: false },
		name: "item with the market switched off",
	},
];

/** The item as the database gives it back, like every reader sees it. */
async function stored(fields: Record<string, unknown>) {
	const { _id } = await StoreItemModel.create({
		name: "Sample",
		price: 1000,
		quality: "Rare",
		type: "Hat",
		...fields,
	});
	const doc = await StoreItemModel.findById(_id).lean<
		CatalogDoc & StoreItemLike
	>();
	if (!doc) {
		throw new Error("no sample item");
	}
	return doc;
}

/** Whether the floor refuses the move. */
const floorRefuses = (itemId: CatalogDoc["_id"], move: LeaveMove) =>
	assertMayLeave([itemId], move).then(
		() => false,
		() => true
	);

describe("every rule gives the same answer", () => {
	test.each(SAMPLES)("$name", async ({ closed, fields }) => {
		const doc = await stored(fields);
		const answers = async () => {
			const refusals = moveRefusals(doc);
			const catalog = toCatalogItem(doc, []);
			const floor = await Promise.all(
				MOVES.map((move) => floorRefuses(doc._id, move))
			);
			return {
				catalog: [
					...(catalog.tradable ? [] : ["trade"]),
					...(catalog.giftable ? [] : ["gift"]),
					...(catalog.marketable ? [] : ["market"]),
				],
				floor: MOVES.filter((_, i) => floor[i]),
				page: defUses(doc)
					.filter(({ allowed, kind }) => kind !== "craft" && !allowed)
					.map(({ kind }) => kind),
				pickers: MOVES.filter((move) => refusals?.[move]),
				shopAndDelete: [
					...(isSellable(doc) ? [] : ["shop"]),
					...(isKeepsakeItem(doc) ? ["delete"] : []),
				],
			};
		};
		const moves = MOVES.filter((move) => closed.includes(move));
		expect(await answers()).toEqual({
			catalog: moves,
			floor: moves,
			page: [...closed],
			pickers: moves,
			shopAndDelete: closed.filter((way) => way === "shop" || way === "delete"),
		});
	});
});

describe("a Secret Santa gift", () => {
	test("may hold what the Gift Shop sells (#1350), not what stays with its owner", async () => {
		const card = await stored({ function: "Item_Gift25" });
		const medal = await stored({ type: "Medal" });
		const off = await stored({ isGiftable: false });
		expect(await floorRefuses(card._id, "santa")).toBe(false);
		expect(await floorRefuses(medal._id, "santa")).toBe(true);
		expect(await floorRefuses(off._id, "santa")).toBe(true);
	});
});
