// HTTP-level checks of /api/market/mysteryboxes: idempotent replay and
// concurrency of the box buy (spend path), the replayed create, the
// inventory picker, a create with an item that is gone, the withdraw, and the
// paused bundles whose items are not shown yet.
import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { InventoryItemModel, MysteryboxModel } from "@hype/db";

import { giveStakeItems } from "../../services/market/market.fixtures";
import {
	credits,
	loadMarketRoutesSuite,
	makeRouteItem,
	ownerOf,
} from "./market-routes.fixtures";

const { call, makeBox, makeUser } = await loadMarketRoutesSuite();

describe("bundle buy (spend path)", () => {
	test("exact retry replays; creator paid once", async () => {
		const seller = await makeUser();
		const buyer = await makeUser({ credits: 5000 });
		const boxId = await makeBox(seller, 25);
		const key = randomUUID();
		const first = await call("POST", `/mysteryboxes/${boxId}/buy`, {
			key,
			user: buyer,
		});
		expect(first.status).toBe(200);
		const firstBody = (await first.json()) as { items: unknown[] };
		expect(firstBody.items).toHaveLength(2);
		const replay = await call("POST", `/mysteryboxes/${boxId}/buy`, {
			key,
			user: buyer,
		});
		expect(replay.headers.get("idempotent-replayed")).toBe("true");
		expect(await replay.json()).toEqual(firstBody);
		expect(await credits(buyer)).toBe(2500);
		expect(await credits(seller)).toBe(2500);
		expect(await InventoryItemModel.countDocuments({ userId: buyer.id })).toBe(
			2
		);
	});

	test("concurrent buyers: one sale", async () => {
		const seller = await makeUser();
		const boxId = await makeBox(seller, 10);
		const buyers = await Promise.all(
			[0, 1, 2, 3].map(() => makeUser({ credits: 2000 }))
		);
		const results = await Promise.all(
			buyers.map((b) => call("POST", `/mysteryboxes/${boxId}/buy`, { user: b }))
		);
		expect(results.filter((r) => r.status === 200)).toHaveLength(1);
		expect(results.filter((r) => r.status === 409)).toHaveLength(3);
		expect(await credits(seller)).toBe(1000);
		expect((await MysteryboxModel.findById(boxId).lean())?.status).toBe("sold");
	});

	test("replayed create makes one box", async () => {
		const seller = await makeUser();
		const item = await makeRouteItem();
		const itemIds = await giveStakeItems(ownerOf(seller), item._id, 1);
		const key = randomUUID();
		const body = { itemIds, name: "Once", price: 1 };
		const first = await call("POST", "/mysteryboxes", {
			body,
			key,
			user: seller,
		});
		const second = await call("POST", "/mysteryboxes", {
			body,
			key,
			user: seller,
		});
		expect(first.status).toBe(201);
		expect(second.headers.get("idempotent-replayed")).toBe("true");
		expect(await MysteryboxModel.countDocuments({ sellerId: seller.id })).toBe(
			1
		);
	});
});

describe("bundle items from the inventory", () => {
	test("the picker lists the caller's inventory rows", async () => {
		const seller = await makeUser();
		const item = await makeRouteItem();
		const ids = await giveStakeItems(ownerOf(seller), item._id, 2);
		const res = await call("GET", "/mysteryboxes/stake-items?search=route", {
			user: seller,
		});
		expect(res.status).toBe(200);
		const { items } = (await res.json()) as {
			items: { id: string; item: { name: string } }[];
		};
		expect(items.map((s) => s.id).sort()).toEqual([...ids].sort());
		expect(items[0]?.item.name).toBe("Route Hat");
	});

	test("an item that is not the seller's: 409 and nothing is taken", async () => {
		const seller = await makeUser();
		const other = await makeUser();
		const item = await makeRouteItem();
		const mine = await giveStakeItems(ownerOf(seller), item._id, 1);
		const theirs = await giveStakeItems(ownerOf(other), item._id, 1);
		const res = await call("POST", "/mysteryboxes", {
			body: { itemIds: [...mine, ...theirs], name: "Gone", price: 1 },
			user: seller,
		});
		expect(res.status).toBe(409);
		expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
			"ITEM_UNAVAILABLE"
		);
		expect(
			await InventoryItemModel.countDocuments({ _id: { $in: mine } })
		).toBe(1);
		expect(await MysteryboxModel.countDocuments({ sellerId: seller.id })).toBe(
			0
		);
	});

	test("50 items fill a box; 51 → the limit in words, nothing is taken", async () => {
		const seller = await makeUser();
		const item = await makeRouteItem();
		const ids = await giveStakeItems(ownerOf(seller), item._id, 51);
		const create = (itemIds: string[]) =>
			call("POST", "/mysteryboxes", {
				body: { itemIds, name: "Full", price: 1 },
				user: seller,
			});
		const over = await create(ids);
		expect(over.status).toBe(400);
		expect(
			((await over.json()) as { error: { message: string } }).error
		).toMatchObject({
			code: "MAX_ITEMS",
			message: "A bundle can hold at most 50 items.",
		});
		expect(await InventoryItemModel.countDocuments({ userId: seller.id })).toBe(
			51
		);
		expect((await create(ids.slice(1))).status).toBe(201);
		expect(await InventoryItemModel.countDocuments({ userId: seller.id })).toBe(
			1
		);
	});

	test("a withdrawn box gives the items back to the seller's inventory", async () => {
		const seller = await makeUser();
		const boxId = await makeBox(seller, 5);
		expect(await InventoryItemModel.countDocuments({ userId: seller.id })).toBe(
			0
		);
		const res = await call("DELETE", `/mysteryboxes/${boxId}`, {
			user: seller,
		});
		expect(res.status).toBe(200);
		expect(await InventoryItemModel.countDocuments({ userId: seller.id })).toBe(
			2
		);
	});
});

describe("a paused bundle", () => {
	interface Box {
		contentsShown: boolean;
		id: string;
		preview: unknown[];
	}
	const codeOf = async (res: Response) =>
		((await res.json()) as { error: { code: string } }).error.code;

	test("only its seller sees it; it sells after they show the contents", async () => {
		const seller = await makeUser();
		const buyer = await makeUser({ credits: 5000 });
		const boxId = await makeBox(seller, 25);
		await MysteryboxModel.updateOne(
			{ _id: boxId },
			{ $unset: { contentsShown: 1 } }
		);
		const listed = async (user: typeof seller) => {
			const res = await call("GET", "/mysteryboxes?limit=50", { user });
			const { items } = (await res.json()) as { items: Box[] };
			return items.find((b) => b.id === boxId);
		};
		expect(await listed(buyer)).toBeUndefined();
		expect((await listed(seller))?.contentsShown).toBe(false);
		const one = await call("GET", `/mysteryboxes/${boxId}`, { user: buyer });
		expect(await one.json()).toMatchObject({ contents: null, preview: [] });

		const early = await call("POST", `/mysteryboxes/${boxId}/buy`, {
			user: buyer,
		});
		expect(early.status).toBe(409);
		expect(await codeOf(early)).toBe("CONTENTS_HIDDEN");
		expect(await credits(buyer)).toBe(5000);

		const show = (user: typeof seller) =>
			call("POST", `/mysteryboxes/${boxId}/show-contents`, { user });
		expect((await show(buyer)).status).toBe(404);
		expect((await show(seller)).status).toBe(200);
		expect((await listed(buyer))?.preview).toHaveLength(2);
		const bought = await call("POST", `/mysteryboxes/${boxId}/buy`, {
			user: buyer,
		});
		expect(bought.status).toBe(200);
	});

	test("its seller can still withdraw it", async () => {
		const seller = await makeUser();
		const boxId = await makeBox(seller, 5);
		await MysteryboxModel.updateOne(
			{ _id: boxId },
			{ $unset: { contentsShown: 1 } }
		);
		const res = await call("DELETE", `/mysteryboxes/${boxId}`, {
			user: seller,
		});
		expect(res.status).toBe(200);
		expect(await InventoryItemModel.countDocuments({ userId: seller.id })).toBe(
			2
		);
	});
});
