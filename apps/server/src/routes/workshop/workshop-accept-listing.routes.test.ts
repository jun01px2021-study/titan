// Accepting an item submission in the workshop lists it in the shop (#646):
// the store item is made from the submission's own values in the accept's
// transaction, once. One that cannot be sold as it is is not accepted, and
// accepted ones left out are listed by a job (#1330).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { TITLE_ITEM_TYPE } from "@hype/contracts/player-titles";
import type { StaffItemDraft } from "@hype/contracts/staff-items";
import { WORKSHOP_DEFAULT_PRICE } from "@hype/contracts/workshop-destinations";

import {
	type Cast,
	call,
	db,
	ITEMS,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-items-harness";

// After the harness has set the test environment.
const { shopCatalogFilter } = await import("../../services/commerce/items");
const { listingFunction, listingOf, WORKSHOP_LISTING_REASON } = await import(
	"../../services/inventory/staff-items/submission"
);
const { backfillWorkshopListings, listAcceptedWorkshopItems } = await import(
	"../../services/inventory/staff-items/workshop-backfill"
);

let cast: Cast;
let seq = 0;

/** A pending workshop item submission by the player, straight to the database. */
async function submission(
	fields: Record<string, unknown> = {}
): Promise<string> {
	seq += 1;
	const doc = await db.WorkshopSubmissionModel.create({
		itemDescription: "Shouts for a Medic, loudly.",
		itemFunction: "E7B53B",
		itemImage: "https://img.example/tag.png",
		itemName: `Name Tag: Quokka ${seq}`,
		itemPrice: 42_000,
		itemRarity: "Rare",
		itemType: "Name Tag",
		result: "pending",
		steamId: cast.member.steamId,
		title: `Quokka Tag ${seq}`,
		type: "Item",
		userId: cast.member.id,
		...fields,
	});
	return String(doc._id);
}

const accept = (id: string, user: TestUser = cast.mod) =>
	call("POST", `/api/workshop/submissions/${id}/accept`, { body: {}, user });

const itemsFrom = (id: string) =>
	db.StoreItemChangeModel.find({ submissionId: id }).lean();

const inShop = (itemId: string) =>
	db.StoreItemModel.countDocuments({ ...shopCatalogFilter, _id: itemId });

beforeAll(async () => {
	cast = await setUpCast();
	await db.WorkshopSubmissionModel.init();
}, 120_000);

afterAll(tearDown);

describe("accepting an item submission lists it in the shop (#646)", () => {
	test("a moderator's accept makes the store item from the submission, in the shop", async () => {
		const id = await submission({ itemName: "Name Tag: The Quokka" });
		const res = await accept(id);
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			itemId: string | null;
			result: string;
			tickets: number;
		};
		expect(body.result).toBe("accepted");
		expect(body.itemId).toBeString();
		const item = await db.StoreItemModel.findById(body.itemId).lean();
		expect(item).toMatchObject({
			description: "Shouts for a Medic, loudly.",
			function: "E7B53B",
			image: "images/items/name_tag.png",
			name: "Name Tag: The Quokka",
			price: 42_000,
			quality: "Rare",
			type: "Name Tag",
		});
		expect(await inShop(String(body.itemId))).toBe(1);
		const [history] = await itemsFrom(id);
		expect(history).toMatchObject({
			action: "create",
			reason: WORKSHOP_LISTING_REASON,
		});
		const doc = await db.WorkshopSubmissionModel.findById(id).lean();
		expect(doc?.result).toBe("accepted");
	});

	test("accepting again, or after the Item Editor made the item, adds no second item", async () => {
		const id = await submission();
		expect((await accept(id)).status).toBe(200);
		const again = await accept(id);
		expect(again.status).toBe(200);
		expect(((await again.json()) as { itemId: unknown }).itemId).toBeNull();
		expect(await itemsFrom(id)).toHaveLength(1);

		const edited = await submission();
		const draftRes = await call("POST", `${ITEMS}/from-submission/${edited}`, {
			user: cast.root,
		});
		const draft = (await draftRes.json()) as StaffItemDraft;
		const made = await call("POST", ITEMS, {
			body: {
				...draft.values,
				reason: "made in the editor",
				submissionId: edited,
			},
			user: cast.root,
		});
		expect(made.status).toBe(201);
		const res = await accept(edited);
		expect(res.status).toBe(200);
		expect(((await res.json()) as { itemId: unknown }).itemId).toBeNull();
		expect(await itemsFrom(edited)).toHaveLength(1);
	});

	test("a designed title goes on sale with its gradient (#1630)", async () => {
		const id = await submission({
			itemFunction: "sweep 7 9EFFEF D1FFD6",
			itemName: "Title: Quokka Whisperer",
			itemType: TITLE_ITEM_TYPE,
		});
		const res = await accept(id);
		expect(res.status).toBe(200);
		const { itemId } = (await res.json()) as { itemId: string | null };
		const item = await db.StoreItemModel.findById(itemId).lean();
		expect(item).toMatchObject({
			function: "sweep 7 9EFFEF D1FFD6",
			name: "Title: Quokka Whisperer",
			type: TITLE_ITEM_TYPE,
		});
		expect(await inShop(String(itemId))).toBe(1);
	});

	test("a submission with no price is listed at 420.00 credits (#1330)", async () => {
		const id = await submission({ itemPrice: 0 });
		const res = await accept(id);
		expect(res.status).toBe(200);
		const { itemId } = (await res.json()) as { itemId: string | null };
		expect(itemId).toBeString();
		const item = await db.StoreItemModel.findById(itemId).lean();
		expect(item?.price).toBe(WORKSHOP_DEFAULT_PRICE);
		expect(await inShop(String(itemId))).toBe(1);
	});

	test("an item that cannot be sold as it is is not accepted (#1330)", async () => {
		const cases = [
			{ itemType: "Hat" },
			// An item type, but no shop category: in no category on the site or in game.
			{ itemType: "Display" },
			{ itemFunction: "", itemType: "Medic Cry" },
		];
		const ids = await Promise.all(cases.map((fields) => submission(fields)));
		const answers = await Promise.all(
			ids.map(async (id) => {
				const res = await accept(id);
				return {
					body: (await res.json()) as { error?: { code?: string } },
					status: res.status,
				};
			})
		);
		for (const answer of answers) {
			expect(answer.status).toBe(409);
			expect(answer.body.error?.code).toBe("SUBMISSION_NOT_LISTABLE");
		}
		const docs = await db.WorkshopSubmissionModel.find(
			{ _id: { $in: ids } },
			{ result: 1 }
		).lean();
		expect(docs).toHaveLength(3);
		expect(docs.every((doc) => doc.result === "pending")).toBe(true);
		const listed = await db.StoreItemChangeModel.countDocuments({
			submissionId: { $in: ids },
		});
		expect(listed).toBe(0);
	});

	test("a type with work for staff first says so, and is not accepted (#1344)", async () => {
		const problemOf = async (itemType: string) => {
			const id = await submission({ itemFunction: "", itemType });
			const res = await accept(id);
			const body = (await res.json()) as { error?: { message?: string } };
			return [res.status, body.error?.message ?? ""] as const;
		};
		const [weapon, weaponText] = await problemOf("Weapon");
		expect(weapon).toBe(409);
		expect(weaponText).toContain("Its model goes into the game files first");
		const [chest, chestText] = await problemOf("Chest");
		expect(chest).toBe(409);
		expect(chestText).toContain('"Chest" is not taken from players');
	});

	test("a badge is its picture alone and is listed right away (#1344)", async () => {
		const id = await submission({ itemFunction: "", itemType: "Badge" });
		const res = await accept(id);
		expect(res.status).toBe(200);
		const { itemId } = (await res.json()) as { itemId: string | null };
		expect(await db.StoreItemModel.findById(itemId).lean()).toMatchObject({
			image: "https://img.example/tag.png",
			type: "Badge",
		});
	});

	test("a submission that is not an item is only accepted", async () => {
		const res = await accept(await submission({ type: "Map" }));
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			itemId: null,
			result: "accepted",
		});
	});

	test("a player cannot accept, and nothing is listed", async () => {
		const id = await submission();
		const res = await accept(id, cast.member);
		expect(res.status).toBe(403);
		expect(await itemsFrom(id)).toHaveLength(0);
	});
});

describe("the backfill of items accepted before the fix", () => {
	test("dry run counts, apply lists once, a second run lists nothing", async () => {
		await db.WorkshopSubmissionModel.updateMany(
			{ result: "accepted" },
			{ $set: { deleted: true } }
		);
		const old = await submission({
			itemName: "Name Tag: Old Wombat",
			result: "accepted",
		});
		const unpriced = await submission({ itemPrice: 0, result: "accepted" });
		await submission({ itemType: "Hat", result: "accepted" });
		await submission({ itemName: "Name Tag: Hand Made", result: "accepted" });
		await db.StoreItemModel.create({
			name: "Name Tag: Hand Made",
			price: 100,
			quality: "Rare",
			type: "Name Tag",
		});
		const listed = await submission();
		expect((await accept(listed)).status).toBe(200);

		const actor = {
			id: cast.mod.id,
			isRoot: false,
			name: cast.mod.name,
			role: "mod",
			steamId: cast.mod.steamId,
		};
		const dry = await backfillWorkshopListings({ apply: false });
		expect(dry).toEqual({
			accepted: 5,
			alreadyListed: 1,
			cannotList: 1,
			failed: [],
			listed: 0,
			sameName: 1,
			toList: 2,
		});
		expect(await itemsFrom(old)).toHaveLength(0);

		const run = await backfillWorkshopListings({ actor, apply: true });
		expect(run).toMatchObject({ listed: 2, toList: 2 });
		const [history] = await itemsFrom(old);
		expect(await inShop(String(history?.itemId))).toBe(1);
		const [unpricedHistory] = await itemsFrom(unpriced);
		const unpricedItem = await db.StoreItemModel.findById(
			unpricedHistory?.itemId
		).lean();
		expect(unpricedItem?.price).toBe(WORKSHOP_DEFAULT_PRICE);

		const again = await backfillWorkshopListings({ actor, apply: true });
		expect(again).toMatchObject({ alreadyListed: 3, listed: 0, toList: 0 });
	});

	test("the workshop-shop-listing job lists what an accept left out (#1330)", async () => {
		const id = await submission({ itemPrice: 0, result: "accepted" });
		expect(await listAcceptedWorkshopItems()).toMatchObject({ listed: 1 });
		const [history] = await itemsFrom(id);
		expect(history).toMatchObject({
			action: "create",
			reason: WORKSHOP_LISTING_REASON,
		});
		expect(await inShop(String(history?.itemId))).toBe(1);
		expect(await listAcceptedWorkshopItems()).toMatchObject({ listed: 0 });
	});
});

describe("listingOf and listingFunction", () => {
	const base = {
		_id: new db.mongoose.Types.ObjectId(),
		itemDescription: "",
		itemFunction: "",
		itemImage: "",
		itemName: "Medic Cry: Auuuugh",
		itemPrice: 42_000,
		itemRarity: "Rare",
		itemType: "Medic Cry",
		title: "Auuuugh",
		type: "Item",
		userId: new db.mongoose.Types.ObjectId(),
	};

	test("a sound and a Dispenser Theme keep the designer's function", () => {
		expect(
			listingOf({ ...base, itemFunction: "ws_auuuugh_a1b2c3" })
		).toMatchObject({
			function: "ws_auuuugh_a1b2c3",
			name: "Medic Cry: Auuuugh",
			price: 42_000,
			type: "Medic Cry",
		});
		expect(
			listingOf({
				...base,
				itemFunction: "ws_karate_man_d4e5f6,95.40",
				itemName: "Dispenser Theme: Karate Man",
				itemType: "Dispenser Theme",
			})?.function
		).toBe("ws_karate_man_d4e5f6,95.40");
	});

	test("colours lose the # and are upper-cased; a Name Dye stays RED first", () => {
		expect(listingFunction("Name Tag", "#e7b53b")).toBe("E7B53B");
		expect(listingFunction("Name Dye", "#ff0000,#0000ff")).toBe(
			"FF0000,0000FF"
		);
		expect(listingFunction("Name Tag", "not a colour")).toBe("");
	});

	test("a title keeps its gradient, a chat bubble its line (#1630)", () => {
		expect(listingFunction(TITLE_ITEM_TYPE, "sweep 7 9effef d1ffd6")).toBe(
			"sweep 7 9EFFEF D1FFD6"
		);
		expect(listingFunction(TITLE_ITEM_TYPE, "4bdeff")).toBe("4BDEFF");
		// A building title is one colour in the game.
		expect(listingFunction("Building Title", "sweep 7 9EFFEF D1FFD6")).toBe("");
		expect(listingFunction("Chat Bubble", "#FFFFFF|need a dispenser")).toBe(
			"#FFFFFF|need a dispenser"
		);
	});

	test("no price is 420.00 credits (#1330)", () => {
		expect(
			listingOf({ ...base, itemFunction: "ws_a_b", itemPrice: 0 })?.price
		).toBe(WORKSHOP_DEFAULT_PRICE);
	});

	test("no listing without a shop category or a needed function", () => {
		expect(listingOf({ ...base, itemFunction: "" })).toBeNull();
		expect(
			listingOf({ ...base, itemFunction: "ws_a_b", itemType: "Hat" })
		).toBeNull();
		// A bubble without its words would be a blank item in the shop.
		expect(
			listingOf({ ...base, itemFunction: "", itemType: "Chat Bubble" })
		).toBeNull();
		expect(
			listingOf({ ...base, itemFunction: "ws_a_b", itemType: "Display" })
		).toBeNull();
		expect(
			listingOf({ ...base, itemFunction: "ws_a_b", type: "Map" })
		).toBeNull();
	});
});
