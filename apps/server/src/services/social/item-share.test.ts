// Sharing one exact copy (#1429): a copy in a private inventory can be shared
// by its owner alone, in new texts and in edits.
import { beforeEach, describe, expect, test } from "bun:test";
import { itemToken } from "@hype/contracts/item-mentions";
import {
	InventoryItemModel,
	ItemHistoryModel,
	type mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { lookupItems } from "../core/item-links";
import { player } from "../farm/test-helpers";
import { grantItems } from "../inventory/testing";
import { addComment } from "./comments";
import { loadContentRenderContext, renderContentHtml } from "./content-text";
import { assertItemsShareable } from "./item-share";
import { headCardFor } from "./link-cards/head-card";
import { editPost } from "./post-edit";
import { loadPostItems } from "./post-items";
import { createPost } from "./posts";

setupTestDb("item-share");
beforeEach(clearTestDatabase);

const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});

const PRIVATE = "Only its owner can share an item from a private inventory.";

/** Gives the player one copy; its serial and its text form. */
async function copyFor(who: {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}) {
	const item = await StoreItemModel.create({
		legacyId: 4242,
		name: "Share Hat",
		quality: "Rare",
		type: "Hat",
	});
	const [rowId] = await grantItems(
		{ steamId: who.steamId, userId: who.userId },
		item._id
	);
	const serial = (await InventoryItemModel.findById(rowId).lean())?.serial ?? 0;
	return {
		itemId: item._id,
		serial,
		token: itemToken("Share Hat", { place: "copy", ref: String(serial) }),
	};
}

const hideInventory = (who: { userId: mongoose.Types.ObjectId }) =>
	ProfileModel.updateOne(
		{ userId: who.userId },
		{ $set: { "settings.privateInventory": true } }
	);

describe("sharing a copy", () => {
	test("anyone may share a copy from a public inventory", async () => {
		const owner = await viewer("is-owner");
		const other = await viewer("is-other");
		const { token } = await copyFor(owner);
		const { postId } = await createPost(other, `nice ${token}`);
		expect(postId).toBeTruthy();
	});

	test("only the owner may share from a private inventory", async () => {
		const owner = await viewer("ip-owner");
		const other = await viewer("ip-other");
		const { token } = await copyFor(owner);
		await hideInventory(owner);
		await expect(createPost(other, `look ${token}`)).rejects.toThrow(PRIVATE);
		const { postId } = await createPost(owner, `mine ${token}`);
		await expect(addComment(other, postId, token)).rejects.toThrow(PRIVATE);
	});

	test("an edit is asked about the copies it adds, not the ones it had", async () => {
		const owner = await viewer("ie-owner");
		const other = await viewer("ie-other");
		const { token } = await copyFor(owner);
		const { postId } = await createPost(other, `nice ${token}`);
		await hideInventory(owner);
		await editPost(other, postId, `very nice ${token}`);
		const { postId: empty } = await createPost(other, "nothing here");
		await expect(editPost(other, empty, `now ${token}`)).rejects.toThrow(
			PRIVATE
		);
	});

	test("a copy hidden later is a plain link, except in its owner's text", async () => {
		const owner = await viewer("ih-owner");
		const other = await viewer("ih-other");
		const { token } = await copyFor(owner);
		const written = async (authorId: string) => {
			const doc = { authorId, message: token };
			return renderContentHtml(doc, await loadContentRenderContext([doc]));
		};
		expect(await written(other.id)).toContain("item-card");
		await hideInventory(owner);
		expect(await written(owner.id)).toContain("item-card");
		const html = await written(other.id);
		expect(html).toContain(">Share Hat</a>");
		expect(html).not.toContain("item-card");
	});

	test("a wrapped present is not shared, and its card hides the item", async () => {
		const owner = await viewer("iw-owner");
		const { itemId, serial, token } = await copyFor(owner);
		const last = await ItemHistoryModel.findOne({ serial })
			.sort({ seq: -1 })
			.lean();
		await ItemHistoryModel.create({
			at: new Date(),
			event: "wrapped",
			holderId: owner.userId,
			itemId,
			location: "inventory",
			seq: (last?.seq ?? 0) + 1,
			serial,
		});
		await expect(assertItemsShareable(owner.id, token)).rejects.toThrow(
			"wrapped present"
		);
		const card = (await lookupItems([token])).get(`/item/${serial}`);
		expect(card).toMatchObject({ id: "", name: "A Carefully Wrapped Gift" });
		expect(card).not.toHaveProperty("copy");
	});

	test("a copy brings its level, effect and paint", async () => {
		const owner = await viewer("im-owner");
		const { serial, token } = await copyFor(owner);
		await InventoryItemModel.updateOne(
			{ serial },
			{
				$set: {
					level: 42,
					paint: { at: new Date(), key: "test", spec: "FF0000" },
					unusual: 13,
				},
			}
		);
		const card = (await lookupItems([token])).get(`/item/${serial}`);
		expect(card?.copy).toMatchObject({
			level: 42,
			paint: { spec: "FF0000" },
			serial,
			unusual: { id: 13 },
		});
		const post = {
			_id: "p1",
			payload: { itemRefs: [{ itemId: card?.id, serial }], itemTotal: 1 },
		};
		const shown = async () =>
			(await loadPostItems([post])).get("p1")?.list[0]?.level;
		expect(await shown()).toBe(42);
		await hideInventory(owner);
		expect(await shown()).toBeUndefined();
	});
});

describe("the items of a text", () => {
	test("a shared bounty head brings the head it was taken in", async () => {
		const owner = await viewer("bh-owner");
		const item = await StoreItemModel.create({
			name: "Bounty Head",
			quality: "Rare",
			type: "Bounty Head",
		});
		const [rowId] = await grantItems(
			{ steamId: owner.steamId, userId: owner.userId },
			item._id
		);
		await InventoryItemModel.updateOne(
			{ _id: rowId },
			{
				$set: {
					bountyHead: {
						amountCents: 500,
						claimEventId: "share:1",
						claimedAt: new Date(),
						class: "medic",
						items: [],
						team: "blu",
						victimName: "Old <b> Name",
						victimSteamId: "76561198200009201",
					},
				},
			}
		);
		const serial = (await InventoryItemModel.findById(rowId).lean())?.serial;
		const doc = {
			authorId: owner.id,
			message: itemToken("x", { place: "copy", ref: String(serial) }),
		};
		const html = renderContentHtml(doc, await loadContentRenderContext([doc]));
		expect(html).toContain("data-copy=");
		expect(html).toContain("medic");
		expect(html).not.toContain("<b>");

		const link = `https://titan.tf/item/${serial}`;
		expect(await headCardFor(link)).toMatchObject({
			domain: "titan.tf",
			image: null,
			item: { head: { class: "medic" }, href: `/item/${serial}` },
			url: link,
		});
		await hideInventory(owner);
		expect(await headCardFor(link)).toBeNull();
	});

	test("a link to another item or page has no head card", async () => {
		const { serial } = await copyFor(await viewer("nh-owner"));
		for (const url of [
			`https://titan.tf/item/${serial}`,
			"https://titan.tf/item/999999999",
			"https://titan.tf/drops",
			`https://example.com/item/${serial}`,
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one link after the other.
			expect(await headCardFor(url)).toBeNull();
		}
	});

	test("are found by id, by old number and by copy", async () => {
		const owner = await viewer("il-owner");
		const { itemId, serial, token } = await copyFor(owner);
		const shop = itemToken("x", { place: "shop", ref: String(itemId) });
		const found = await lookupItems([`${token} ${shop}`, "old !item 4242"]);
		expect([...found.keys()].sort()).toEqual(
			[`/item/${serial}`, `/shop?item=${itemId}`, "/items/4242"].sort()
		);
		for (const card of found.values()) {
			expect(card).toMatchObject({
				id: String(itemId),
				name: "Share Hat",
				quality: "Rare",
			});
		}
	});
});
