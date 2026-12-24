// Awards on forum threads (#172) over HTTP: paid like those on activity posts,
// refused where the thread's reactions are, and quiet in a muted thread.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { AwardCount } from "@hype/contracts/awards";
import type { AwardsResponse } from "@hype/contracts/post-extras";

import { makeThread } from "../../testing/staff-content-fixtures";
import {
	call,
	codeOf,
	db,
	getJson,
	makeUser,
	oid,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-content-harness";

const {
	BlockModel,
	ContentAwardModel,
	ForumThreadModel,
	ForumThreadPrefModel,
	LedgerEntryModel,
	NotificationModel,
	ProfileModel,
} = db;

let author: TestUser;
let reader: TestUser;

beforeAll(async () => {
	({ alice: author, bob: reader } = await setUpCast());
}, 60_000);

afterAll(tearDown, 60_000);

interface Detail {
	thread: { awards?: AwardCount[] };
	viewer: { canAward?: boolean };
}

const url = (id: string) => `/api/forum/threads/${id}/awards`;

const give = (
	user: TestUser | null,
	id: string,
	award = "helpful",
	gems = 100
) => call("POST", url(id), user, { award, gems });

const gemsOf = async (user: TestUser) =>
	(await ProfileModel.findOne({ userId: user.id }).lean())?.gems;

const read = (id: string, user: TestUser | null) =>
	getJson<Detail>(`/api/forum/threads/${id}`, user);

/** A new player each time: one may give only ten awards a minute. */
async function giver(gems = 1000) {
	const user = await makeUser();
	await ProfileModel.updateOne({ userId: user.id }, { $set: { gems } });
	return user;
}

/** Refused with this status and code; the player keeps their 1,000 gems. */
async function refused(
	user: TestUser,
	id: string,
	status: number,
	code: string
) {
	const res = await give(user, id);
	expect(res.status).toBe(status);
	expect(await codeOf(res)).toBe(code);
	expect(await gemsOf(user)).toBe(1000);
	expect(await ContentAwardModel.countDocuments({ targetId: id })).toBe(0);
}

describe("an award on a thread", () => {
	test("is paid once and shows on the thread and in the list", async () => {
		const id = await makeThread(author);
		const user = await giver();
		expect((await read(id, user)).viewer.canAward).toBe(true);
		const res = await give(user, id);
		expect(res.status).toBe(200);
		const awards = [{ award: "helpful" as const, count: 1 }];
		expect(((await res.json()) as AwardsResponse).awards).toEqual(awards);
		expect(await gemsOf(user)).toBe(900);
		expect(
			await LedgerEntryModel.findOne({
				reason: "social.award",
				refId: id,
			}).lean()
		).toMatchObject({ delta: -100, refType: "ForumThread" });

		expect((await read(id, null)).thread.awards).toEqual(awards);
		const { items } = await getJson<{
			items: { awards?: AwardCount[]; id: string }[];
		}>("/api/forum/threads", reader);
		expect(items.find((thread) => thread.id === id)?.awards).toEqual(awards);
		const givers = await getJson<{
			items: { player: { steamId: string } }[];
		}>(url(id), null);
		expect(givers.items).toMatchObject([{ player: { steamId: user.steamId } }]);
	});

	test("is refused without enough gems", async () => {
		const id = await makeThread(author);
		const user = await giver(99);
		const res = await give(user, id);
		expect(res.status).toBe(400);
		expect(await codeOf(res)).toBe("INSUFFICIENT_FUNDS");
		expect(await gemsOf(user)).toBe(99);
	});

	test("is refused for your own thread", async () => {
		const own = await giver();
		const id = await makeThread(own);
		expect((await read(id, own)).viewer.canAward).toBe(false);
		await refused(own, id, 403, "FORBIDDEN");
	});

	test("is refused on a locked, archived or deleted thread", async () => {
		const cases = [
			[{ locked: true }, 403, "THREAD_LOCKED"],
			[{ archivedAt: new Date() }, 403, "THREAD_ARCHIVED"],
			[{ deleted: 1 }, 404, "THREAD_NOT_FOUND"],
		] as const;
		await Promise.all(
			cases.map(async ([fields, status, code]) => {
				const id = await makeThread(author);
				await ForumThreadModel.updateOne({ _id: id }, { $set: fields });
				await refused(await giver(), id, status, code);
				if (status === 403) {
					expect((await read(id, reader)).viewer.canAward).toBe(false);
				}
			})
		);
	});

	test("is refused on either side of a block", async () => {
		const id = await makeThread(author);
		const [blocker, blocked] = [await giver(), await giver()];
		await BlockModel.create([
			{ blockedId: oid(author.id), blockerId: oid(blocker.id) },
			{ blockedId: oid(blocked.id), blockerId: oid(author.id) },
		]);
		await refused(blocker, id, 403, "BLOCKED");
		await refused(blocked, id, 403, "BLOCKED");
	});

	test("tells the author, but not when they muted the thread", async () => {
		const [loud, quiet] = [
			await makeThread(author, { title: "Best ramp maps" }),
			await makeThread(author),
		];
		await ForumThreadPrefModel.create({
			level: "muted",
			threadId: oid(quiet),
			userId: oid(author.id),
		});
		const user = await giver();
		await give(user, loud);
		expect((await give(user, quiet)).status).toBe(200);
		const rows = await NotificationModel.find({ type: "forum.award" }).lean();
		const about = (id: string) =>
			rows.filter(
				(row) => (row.payload as { threadId?: string }).threadId === id
			);
		expect(about(quiet)).toEqual([]);
		expect(about(loud)).toMatchObject([
			{
				message: expect.stringContaining(
					'gave your thread the Helpful award: "Best ramp maps"'
				),
				title: "New Award",
			},
		]);
	});
});
