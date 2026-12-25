// The owners list of one copy (history-views.ts ownerSpans, shown on
// /item/<serial>): one span per owner, newest first, each until the next
// owner took it (or it was used up), from the real history entries of a
// copy that was unboxed, traded, sold on the market and used.
import { describe, expect, test } from "bun:test";
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";
import { InventoryItemModel, mongoose } from "@hype/db";

import { buyListing, createListing } from "../market/listings";
import { acceptOffer } from "../market/trades";
import { listDrops } from "./drops-views";
import {
	actor,
	entriesOf,
	giveCopy,
	makePlayer,
	makeStoreItem,
	rowIdOf,
	sendTrade,
	setupHistoryDb,
} from "./history-test-helpers";
import { getItemHistory, ownerSpans } from "./history-views";

setupHistoryDb();

const at = (n: number) => new Date(Date.UTC(2026, 11, n));
const id = () => new mongoose.Types.ObjectId();

describe("ownerSpans", () => {
	test("each owner holds the copy until the next one; the newest until it is gone", () => {
		const [a, b, c] = [id(), id(), id()];
		const spans = ownerSpans(
			[
				{ at: at(4), event: "sold", recorded: true, seq: 3, toUserId: c },
				{ at: at(3), event: "traded", recorded: true, seq: 2, toUserId: b },
				{ at: at(1), event: "created", recorded: false, seq: 1, toUserId: a },
			],
			at(5)
		);
		const span = (
			from: Date,
			how: "created" | "sold" | "traded" | "won",
			recorded: boolean,
			until: Date,
			userId: mongoose.Types.ObjectId
		) => ({ from, how, recorded, until, userId: String(userId) });
		expect(spans).toEqual([
			span(at(4), "sold", true, at(5), c),
			span(at(3), "traded", true, at(4), b),
			span(at(1), "created", false, at(3), a),
		]);
		expect(ownerSpans([], null)).toEqual([]);
	});

	test("an owner event to the player who already holds it starts no new owner", () => {
		const [a, b] = [id(), id()];
		const spans = ownerSpans(
			[
				{ at: at(6), event: "won", recorded: true, seq: 4, toUserId: b },
				{ at: at(5), event: "traded", recorded: true, seq: 3, toUserId: b },
				{ at: at(2), event: "created", recorded: true, seq: 1, toUserId: a },
			],
			null
		);
		expect(spans.map((s) => [s.userId, s.from, s.until])).toEqual([
			[String(b), at(5), null],
			[String(a), at(2), at(5)],
		]);
	});
});

describe("ownerSpans of a title's one item (#843)", () => {
	const gone = (n: number) => ({
		at: at(n),
		event: "revoked" as const,
		location: "gone" as const,
		recorded: true,
		seq: n,
		via: "title",
	});

	test("a holder has it until it is taken back; a rest belongs to nobody", () => {
		const [a, b] = [id(), id()];
		const spans = ownerSpans(
			[
				{
					at: at(8),
					event: "unlocked",
					holderId: b,
					location: "inventory",
					recorded: true,
					seq: 9,
					via: "titlegrant",
				},
				gone(6),
				{
					at: at(4),
					event: "traded",
					holderId: b,
					location: "inventory",
					recorded: true,
					seq: 5,
					toUserId: b,
					via: "titlegrant",
				},
				gone(4),
				{ at: at(1), event: "created", recorded: true, seq: 1, toUserId: a },
			],
			null
		);
		expect(spans.map((s) => [s.userId, s.how, s.from, s.until])).toEqual([
			[String(b), "title", at(8), null],
			[String(b), "title", at(4), at(6)],
			[String(a), "created", at(1), at(4)],
		]);
	});

	test("while it rests, the last holder's time ended", () => {
		const a = id();
		const spans = ownerSpans(
			[
				gone(3),
				{ at: at(1), event: "created", recorded: true, seq: 1, toUserId: a },
			],
			at(3)
		);
		expect(spans.map((s) => [s.userId, s.from, s.until])).toEqual([
			[String(a), at(1), at(3)],
		]);
	});
});

describe("getItemHistory owners", () => {
	test("unboxed, traded, sold on the market: three owners with dates, current first", async () => {
		const ann = await makePlayer("ann");
		const bob = await makePlayer("bob");
		const cat = await makePlayer("cat", { credits: 10_000 });
		const hat = await makeStoreItem({ price: 1000 });
		const copy = await giveCopy(ann, hat._id);
		await acceptOffer(actor(bob), await sendTrade(ann, bob, [copy.id]));
		const listing = await createListing(
			actor(bob),
			await rowIdOf(copy.serial),
			600
		);
		await buyListing(actor(cat), listing.id);

		const history = await getItemHistory(copy.serial, null, { limit: 20 });
		const entries = await entriesOf(copy.serial);
		const dateOf = (event: string) =>
			entries.find((e) => e.event === event)?.at.toISOString();

		expect(history?.stats.owners).toBe(3);
		expect(
			history?.owners.map((o) => [o.player?.name, o.how, o.from, o.until])
		).toEqual([
			["cat", "sold", dateOf("sold"), null],
			["bob", "traded", dateOf("traded"), dateOf("sold")],
			["ann", "created", dateOf("created"), dateOf("traded")],
		]);
		// Listing and unlisting never change the owner.
		expect(history?.owners.every((o) => o.recorded)).toBe(true);
	});
});

describe("the copy a history page and a drops row show", () => {
	/** A found Epic hat with a level and an Unusual effect. */
	async function foundCopy() {
		const owner = await makePlayer("ann");
		const hat = await makeStoreItem({ name: "Loud Hat", quality: "Epic" });
		const copy = await giveCopy(owner, hat._id);
		await InventoryItemModel.updateOne(
			{ _id: copy.id },
			{ $set: { level: 12, unusual: 13 } }
		);
		return { ...copy, itemId: String(hat._id), owner };
	}

	test("come with the copy's own fields", async () => {
		const { itemId, serial } = await foundCopy();
		const own = { id: itemId, level: 12, serial, unusual: { id: 13 } };
		const history = await getItemHistory(serial, null, { limit: 20 });
		expect(history?.item).toMatchObject(own);
		const feed = await listDrops({}, { limit: 20 });
		expect(feed.items[0]).toMatchObject({ item: own, serial });
	});

	test("name the copy's inventory row to its owner only", async () => {
		const { id: copyId, owner, serial } = await foundCopy();
		const other = await makePlayer("bob");
		const copyFor = async (viewer: { id: string } | null) =>
			(await getItemHistory(serial, viewer, { limit: 20 }))?.state.copyId;
		expect(await copyFor({ id: String(owner.userId) })).toBe(copyId);
		expect(await copyFor({ id: String(other.userId) })).toBeNull();
		expect(await copyFor(null)).toBeNull();
	});

	test("say nothing about what is in a present", async () => {
		const { id: copyId, itemId, serial } = await foundCopy();
		const giver = await makePlayer("bob");
		await InventoryItemModel.updateOne(
			{ _id: copyId },
			{ $set: { wrap: { at: new Date(), by: giver.userId } } }
		);
		const history = await getItemHistory(serial, null, { limit: 20 });
		const feed = await listDrops({}, { limit: 20 });
		expect(feed.items[0]?.serial).toBeNull();
		for (const item of [history?.item, feed.items[0]?.item]) {
			expect(item).toMatchObject({ id: "", name: PRESENT_NAME });
			const text = JSON.stringify(item);
			expect(text).not.toContain("Loud Hat");
			expect(text).not.toContain(itemId);
		}
	});
});
