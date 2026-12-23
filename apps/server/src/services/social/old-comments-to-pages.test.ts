// #1636: the comments of events, votes, workshop submissions and trades become
// comments of their pages. The copy keeps ids, authors, dates and removals, is
// safe to repeat, tells nobody and never touches the old rows; the catch-up
// carries over the gap without undoing what players did after the switch.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	EventModel,
	mongoose,
	NotificationModel,
	PostModel,
	ReplyModel,
	Tf2ListingModel,
	WITH_PAGE_THREADS,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import {
	comparePageComments,
	MOVED_TYPES,
	type MovedType,
	movePageComments,
} from "./old-comments-to-pages";
import { addPageComment, listPageComments } from "./page-comments";

setupTestDb("old-comments-to-pages");
beforeEach(clearTestDatabase);

const id = () => new mongoose.Types.ObjectId();
const old = (name: string) => mongoose.connection.collection(name);
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));
const NOTHING = { added: 0, changed: 0, pages: 0, removed: 0 };
const copy = (type: MovedType, write = true) =>
	movePageComments(type, { mode: "copy" }, write);
const catchUp = (type: MovedType, since: Date) =>
	movePageComments(type, { mode: "catch-up", since }, true);
const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});
const thread = (pageId: mongoose.Types.ObjectId) =>
	PostModel.findOne({ pageId: String(pageId) }, null, WITH_PAGE_THREADS).lean();

async function seedEvent() {
	const host = await viewer("Host");
	const ann = await viewer("Ann");
	const event = await EventModel.create({
		hostId: new mongoose.Types.ObjectId(host.id),
		startAt: at(0),
		title: "Friday Cup",
	});
	const row = (minute: number, message: string, more: object = {}) => ({
		_id: id(),
		authorId: new mongoose.Types.ObjectId(ann.id),
		createdAt: at(minute),
		eventId: event._id,
		message,
		steamId: ann.steamId,
		...more,
	});
	const first = row(1, "it\\'s on", { legacyId: 7 });
	const second = row(2, "see you");
	await old("event_comments").insertMany([first, second]);
	return { ann, event, first, host, row, second };
}

async function seedTrade() {
	const owner = await viewer("Owner");
	const trade = await Tf2ListingModel.create({
		bumpedAt: at(0),
		ownerId: new mongoose.Types.ObjectId(owner.id),
		ownerSteamId: owner.steamId,
		tradeOfferUrl: "https://steamcommunity.com/tradeoffer/new/",
	});
	const [writer, mod] = [id(), id()];
	const row = (minute: number, body: string, more: object = {}) => ({
		_id: id(),
		authorId: writer,
		authorSteamId: "76561198000000001",
		body,
		createdAt: at(minute),
		deleted: false,
		deletedAt: null,
		deletedBy: null,
		deletedReason: null,
		editedAt: null,
		hidden: false,
		hiddenAt: null,
		hiddenBy: null,
		hiddenReason: null,
		postId: trade._id,
		postKind: "listing",
		updatedAt: at(minute),
		...more,
	});
	const shown = row(1, "two keys?", { editedAt: at(2) });
	const own = row(3, "mine", {
		deleted: true,
		deletedAt: at(4),
		deletedBy: writer,
	});
	const staff = row(5, "spam", {
		deleted: true,
		deletedAt: at(6),
		deletedBy: mod,
		deletedReason: "spam",
	});
	const hidden = row(7, "rude", {
		hidden: true,
		hiddenAt: at(8),
		hiddenBy: mod,
		hiddenReason: "rude",
	});
	await old("tf2_trade_comments").insertMany([shown, own, staff, hidden]);
	return { hidden, mod, own, row, shown, staff, trade };
}

describe("copy", () => {
	test("a dry run writes nothing", async () => {
		await seedEvent();
		expect(await copy("event", false)).toEqual({
			...NOTHING,
			added: 2,
			pages: 1,
		});
		expect((await comparePageComments("event")).new.rows).toBe(0);
		expect(
			await PostModel.countDocuments({}).setOptions(WITH_PAGE_THREADS)
		).toBe(0);
	});

	test("an event keeps its comments; a second run finds nothing", async () => {
		const { ann, event, first, second } = await seedEvent();
		const before = await old("event_comments").find().toArray();
		expect(await copy("event")).toEqual({ ...NOTHING, added: 2, pages: 1 });
		expect(await copy("event")).toEqual(NOTHING);

		const sides = await comparePageComments("event");
		expect(sides.new).toEqual(sides.old);
		expect(sides.new).toEqual({
			authors: 1,
			pages: 1,
			removed: 0,
			rows: 2,
			visible: 2,
		});
		const { items } = await listPageComments("event", String(event._id), null);
		expect(items.map((item) => item.id).sort()).toEqual(
			[first, second].map((row) => String(row._id)).sort()
		);
		expect(items.find((i) => i.id === String(first._id))?.message).toBe(
			"it's on"
		);
		expect(await ReplyModel.findById(second._id).lean()).toMatchObject({
			authorId: new mongoose.Types.ObjectId(ann.id),
			authorSteamId: ann.steamId,
			createdAt: at(2),
			message: "see you",
		});
		expect((await thread(event._id))?.commentCount).toBe(2);
		expect(await old("event_comments").find().toArray()).toEqual(before);
		expect(await NotificationModel.countDocuments({})).toBe(0);
	});

	test("a trade's removed and hidden comments stay out of sight", async () => {
		const { hidden, mod, own, shown, staff, trade } = await seedTrade();
		expect(await copy("trade")).toEqual({ ...NOTHING, added: 4, pages: 1 });
		const sides = await comparePageComments("trade");
		expect(sides.new).toEqual(sides.old);
		expect(sides.new).toMatchObject({ removed: 3, visible: 1 });
		const { items } = await listPageComments("trade", String(trade._id), null);
		expect(items.map((item) => item.id)).toEqual([String(shown._id)]);
		const row = (_id: mongoose.Types.ObjectId) =>
			ReplyModel.findById(_id).lean();
		expect(await row(shown._id)).toMatchObject({ editedAt: at(2) });
		expect((await row(own._id))?.deleted).toBe(1);
		expect(await row(staff._id)).toMatchObject({
			deleted: 2,
			deletedAt: at(6),
			deletedById: mod,
			deletedReason: "spam",
		});
		expect(await row(hidden._id)).toMatchObject({
			deleted: 2,
			deletedReason: "rude",
		});
	});

	test("votes and workshop submissions, also of a page that is gone", async () => {
		for (const [type, page] of [
			["vote", "voteId"],
			["workshop", "workshopId"],
		] as const) {
			const pageId = id();
			// biome-ignore lint/performance/noAwaitInLoops: one kind after the other
			await old(`${type}_comments`).insertOne({
				createdAt: at(1),
				message: "nice",
				[page]: pageId,
				userId: id(),
			});
			expect(await copy(type)).toEqual({ ...NOTHING, added: 1, pages: 1 });
			const sides = await comparePageComments(type);
			expect(sides.new).toEqual(sides.old);
			expect((await thread(pageId))?.commentCount).toBe(1);
		}
		expect(MOVED_TYPES.length).toBe(4);
	});

	test("a later copy follows edits, removals and restores", async () => {
		const { hidden, shown } = await seedTrade();
		await copy("trade");
		const trades = old("tf2_trade_comments");
		await trades.updateOne(
			{ _id: hidden._id },
			{ $set: { hidden: false, hiddenAt: null, hiddenReason: null } }
		);
		await trades.updateOne(
			{ _id: shown._id },
			{ $set: { body: "three keys?", editedAt: at(9) } }
		);
		expect(await copy("trade")).toEqual({ ...NOTHING, changed: 2 });
		const restored = await ReplyModel.findById(hidden._id).lean();
		expect(restored?.deleted).toBe(0);
		expect(restored?.deletedReason).toBeUndefined();
		expect((await ReplyModel.findById(shown._id).lean())?.message).toBe(
			"three keys?"
		);
	});
});

describe("catch-up", () => {
	test("carries over the gap and keeps what players did since", async () => {
		const { ann, event, first, host, row, second } = await seedEvent();
		await copy("event");
		const since = at(10);
		const pageId = String(event._id);
		// Old side, after the copy: one more comment, one deleted for good.
		const late = row(11, "late");
		await old("event_comments").insertOne(late);
		await old("event_comments").deleteOne({ _id: second._id });
		// New side, after the switch: an answer, and an edit of the first.
		const { comment } = await addPageComment(
			host,
			"event",
			pageId,
			"welcome",
			String(first._id)
		);
		await ReplyModel.updateOne(
			{ _id: first._id },
			{ $set: { editedAt: at(12), message: "changed here" } }
		);
		expect(await catchUp("event", since)).toEqual({
			...NOTHING,
			added: 1,
			removed: 1,
		});
		expect(await catchUp("event", since)).toEqual(NOTHING);
		const { items } = await listPageComments("event", pageId, ann);
		expect(items.map((item) => item.id).sort()).toEqual(
			[String(first._id), String(late._id), comment.id].sort()
		);
		expect(await ReplyModel.findById(first._id).lean()).toMatchObject({
			commentCount: 1,
			message: "changed here",
		});
		expect((await thread(event._id))?.commentCount).toBe(3);
	});
});
