// Related threads (#1215): picked by category and title topic, never the
// current, deleted, archived or pinned threads; trending when nothing matches.
// Run: cd apps/server && bun test src/services/forum/related.test.ts
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import {
	createDb,
	ForumCategoryModel,
	ForumThreadModel,
	mongoose,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import type { ObjectId } from "./mongo";
import {
	RELATED_LIMIT,
	relatedScore,
	relatedThreads,
	titleTerms,
} from "./related";

const authorId = new mongoose.Types.ObjectId();
const steamId = "76561198000000077";
const DAY = 86_400_000;
const MARKDOWN_RE = /\*\*|`|\]\(|https?:/;
const ids: Record<string, string> = {};
const cats: Record<string, ObjectId> = {};

async function thread(
	key: string,
	title: string,
	extra: Record<string, unknown> = {}
): Promise<string> {
	const doc = await ForumThreadModel.create({
		authorId,
		message: `**${title}** body with [a link](https://titan.tf) and \`code\``,
		steamId,
		title,
		...extra,
	});
	const id = String(doc._id);
	ids[key] = id;
	return id;
}

beforeAll(async () => {
	await createDb({ DATABASE_URL: SERVER_TEST_DB_URL, NODE_ENV: "test" });
	await resetTestDatabase();
	const [bugs, maps, other] = await ForumCategoryModel.create([
		{ color: "ff0000", name: "bugs" },
		{ color: "00ff00", name: "maps" },
		{ color: "0000ff", name: "other" },
	]);
	cats.bugs = bugs?._id as ObjectId;
	cats.maps = maps?._id as ObjectId;
	cats.other = other?._id as ObjectId;
	const now = Date.now();
	await thread("current", "Payload cart stuck on upward", {
		tagIds: [cats.bugs],
	});
	await thread("sameCat", "Medic uber not charging", {
		commentCount: 4,
		lastActivityAt: new Date(now - DAY),
		tagIds: [cats.bugs],
	});
	await thread("sameCatOld", "Old crash report", {
		lastActivityAt: new Date(now - 400 * DAY),
		tagIds: [cats.bugs],
	});
	await thread("topic", "Upward payload cart stuck again", {
		tagIds: [cats.maps],
	});
	await thread("oneWord", "Payload races are fun", { tagIds: [cats.other] });
	await thread("unrelated", "Trading hats", {
		score: 999,
		tagIds: [cats.other],
	});
	await thread("deleted", "Payload cart stuck on upward too", {
		deleted: 1,
		tagIds: [cats.bugs],
	});
	await thread("archived", "Payload cart stuck forever", {
		tagIds: [cats.bugs],
	});
	// Not in the schema yet (#451 adds it): written straight to the collection.
	await ForumThreadModel.collection.updateOne(
		{ _id: new mongoose.Types.ObjectId(ids.archived) },
		{ $set: { archivedAt: new Date() } }
	);
	await thread("pinned", "Payload cart rules", {
		pinned: true,
		tagIds: [cats.bugs],
	});
	await thread("lonely", "Zzyzx quux", { tagIds: [] });
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("titleTerms", () => {
	test("lowercase distinct words, no stop words or short words", () => {
		expect(titleTerms("The Payload cart is STUCK on the payload!")).toEqual([
			"payload",
			"cart",
			"stuck",
		]);
		expect(titleTerms("Can't join?")).toEqual(["join"]);
	});
});

describe("relatedScore", () => {
	const now = Date.UTC(2026, 11, 21);
	const current = { tagIds: ["a", "b"], terms: ["payload", "cart", "stuck"] };
	const recent = new Date(now - DAY);

	test("same category ranks above a topic-only match", () => {
		const sameCat = relatedScore(
			current,
			{ lastActivityAt: recent, tagIds: ["a"], terms: ["medic"] },
			now
		);
		const topic = relatedScore(
			current,
			{ lastActivityAt: recent, tagIds: ["z"], terms: ["payload", "cart"] },
			now
		);
		expect(sameCat).not.toBeNull();
		expect(topic).not.toBeNull();
		expect(sameCat as number).toBeGreaterThan(topic as number);
	});

	test("another category needs two shared title words", () => {
		expect(
			relatedScore(
				current,
				{ lastActivityAt: recent, tagIds: ["z"], terms: ["payload"] },
				now
			)
		).toBeNull();
	});

	test("recent activity breaks a tie", () => {
		const fresh = relatedScore(
			current,
			{ lastActivityAt: recent, tagIds: ["a"], terms: [] },
			now
		);
		const stale = relatedScore(
			current,
			{ lastActivityAt: new Date(now - 365 * DAY), tagIds: ["a"], terms: [] },
			now
		);
		expect(fresh as number).toBeGreaterThan(stale as number);
	});
});

describe("relatedThreads", () => {
	test("picks by category and topic, never current, deleted, archived or pinned", async () => {
		const related = await relatedThreads(ids.current as string);
		const got = related.items.map((t) => t.id);
		expect(related.kind).toBe("tag");
		expect(related.tag?.name).toBe("bugs");
		expect(got).toContain(ids.sameCat as string);
		expect(got).toContain(ids.sameCatOld as string);
		expect(got).toContain(ids.topic as string);
		for (const key of [
			"current",
			"deleted",
			"archived",
			"pinned",
			"oneWord",
			"unrelated",
		]) {
			expect(got).not.toContain(ids[key] as string);
		}
		// Same category (and fresh) first; the stale one after it.
		expect(got.indexOf(ids.sameCat as string)).toBeLessThan(
			got.indexOf(ids.sameCatOld as string)
		);
		expect(got.length).toBeLessThanOrEqual(RELATED_LIMIT);
	});

	test("items carry a plain-text excerpt, category, replies and last activity", async () => {
		const related = await relatedThreads(ids.current as string);
		const item = related.items.find((t) => t.id === ids.sameCat);
		// Plain text: markdown markers and bare URLs stripped.
		const excerpt = item?.excerpt ?? "";
		expect(excerpt.startsWith("Medic uber not charging body with a link")).toBe(
			true
		);
		expect(excerpt).not.toMatch(MARKDOWN_RE);
		expect(item?.tags.map((t) => t.name)).toEqual(["bugs"]);
		expect(item?.comments).toBe(4);
		expect(Date.parse(item?.lastActivityAt ?? "")).toBeGreaterThan(0);
	});

	test("falls back to trending, still without the current thread", async () => {
		const related = await relatedThreads(ids.lonely as string);
		const got = related.items.map((t) => t.id);
		expect(related.kind).toBe("trending");
		expect(related.tag).toBeNull();
		expect(got[0]).toBe(ids.unrelated);
		for (const key of ["lonely", "deleted", "archived", "pinned"]) {
			expect(got).not.toContain(ids[key] as string);
		}
	});

	test("ranks without messages and reads only the picks in full (#1459)", async () => {
		const find = spyOn(ForumThreadModel, "find");
		const related = await relatedThreads(ids.current as string);
		const calls = [...find.mock.calls] as unknown[][];
		find.mockRestore();
		const ranking = calls.flatMap(([, fields]) => (fields ? [fields] : []));
		expect(ranking).toHaveLength(2);
		for (const fields of ranking) {
			expect(fields).toMatchObject({ tagIds: 1, title: 1 });
			expect(fields).not.toHaveProperty("message");
		}
		const full = calls.filter(([, fields]) => !fields);
		expect(full).toHaveLength(1);
		// Read by id, still without hidden threads, and sent in ranked order.
		expect(full[0]?.[0]).toMatchObject({ deleted: 0, pinned: false });
		const byId = full[0]?.[0] as { _id: { $in: ObjectId[] } } | undefined;
		expect(related.items.map((t) => t.id)).toEqual(
			(byId?._id.$in ?? []).map(String)
		);
	});
});
