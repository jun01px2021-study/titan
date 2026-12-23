// The later moments of a player (#755, #163): how small events share one post,
// what leaves it again, and which purchases and places are news.
import { beforeEach, describe, expect, test } from "bun:test";

import { DELETED, GlobalLineModel, type mongoose, PostModel } from "@hype/db";

import { makeUser, setupTestDb } from "../commerce/test-helpers";
import {
	renameThing,
	sharePurchase,
	shareSeasonPlace,
	shareThings,
	withdrawThing,
} from "./moment-events-site";

setupTestDb("moment-events-site");
beforeEach(async () => {
	await Promise.all([GlobalLineModel.deleteMany({}), PostModel.deleteMany({})]);
});

const visible = (authorId: mongoose.Types.ObjectId) =>
	PostModel.find({ authorId, deleted: DELETED.visible }).lean();
const HELLO = { id: "a1", name: "Hello" };
const BYE = { id: "a2", name: "Bye" };

describe("small events", () => {
	test("join one post, and the same thing is told once", async () => {
		const ana = await makeUser();
		await shareThings("thread_new", ana, [HELLO]);
		await shareThings("thread_new", ana, [HELLO]);
		await shareThings("thread_new", ana, [BYE]);
		expect((await visible(ana)).map(({ payload }) => payload)).toEqual([
			{ count: 2, things: [BYE, HELLO], total: 2 },
		]);
		expect(await GlobalLineModel.countDocuments()).toBe(0);
	});

	test("one that is gone leaves the post, the last one takes it down", async () => {
		const ana = await makeUser();
		await shareThings("thread_new", ana, [HELLO]);
		await shareThings("thread_new", ana, [BYE]);
		await withdrawThing("thread_new", ana, HELLO.id);
		expect((await visible(ana))[0]?.payload).toEqual({
			count: 1,
			things: [BYE],
			total: 1,
		});
		await withdrawThing("thread_new", ana, BYE.id);
		expect(await visible(ana)).toEqual([]);
	});

	test("a new name shows in the post", async () => {
		const ana = await makeUser();
		await shareThings("thread_new", ana, [HELLO]);
		await renameThing("thread_new", ana, { id: HELLO.id, name: "Hi all" });
		expect((await visible(ana))[0]?.payload).toMatchObject({
			things: [{ id: HELLO.id, name: "Hi all" }],
		});
	});
});

describe("purchases", () => {
	const usd = (netAmount: number) => ({ currency: "usd", netAmount });

	test("a large one is posted and never says what was paid", async () => {
		const ana = await makeUser();
		await sharePurchase(ana, usd(1999), "giftcard", {});
		await sharePurchase(ana, usd(9000), "titan-plus", {});
		await sharePurchase(
			ana,
			{ currency: "jpy", netAmount: 9000 },
			"giftcard",
			{}
		);
		expect(await visible(ana)).toEqual([]);
		await sharePurchase(ana, usd(2000), "giftcard", {});
		const payload = { count: 1, what: "giftcard" };
		expect((await visible(ana)).map((post) => post.payload)).toEqual([payload]);
		expect(await GlobalLineModel.find().lean()).toMatchObject([
			{ kind: "big_purchase", payload },
		]);
	});
});

describe("season places", () => {
	test("the first three are posted", async () => {
		const [ana, bo] = [await makeUser(), await makeUser()];
		const place = { name: "Season 4", season: 4 };
		await shareSeasonPlace(ana, { ...place, rank: 3 }, {});
		await shareSeasonPlace(bo, { ...place, rank: 4 }, {});
		expect(await visible(ana)).toHaveLength(1);
		expect(await visible(bo)).toEqual([]);
	});
});
