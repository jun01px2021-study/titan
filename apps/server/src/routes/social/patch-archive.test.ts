// Patch notes are a read-only archive (#1421): nobody creates, edits,
// publishes, pins or comments on one, admins included, while the old notes,
// their comments and their RSS entries stay. Blog posts share the routes, the
// feed and the comments, and keep all of it.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	PATCH_NOTES_ARCHIVED,
	RELEASES_URL,
} from "@hype/contracts/release-notes";

import {
	db,
	errorCode,
	makeUser,
	call as request,
	staffLogs,
	type TestUser,
	tearDown,
} from "../../testing/staff-events-news-harness";

const {
	BlogPostModel,
	CommentModel,
	mongoose,
	PatchModel,
	PostModel,
	ServerLogModel,
} = db;

/** Paths are given from /api/social on. */
const call = (
	method: string,
	path: string,
	user: TestUser | null,
	body?: unknown
) => request(method, `/api/social${path}`, user, body);

const NOTE = { content: "- Fixed things", title: "Spring", visible: true };
const WRITES = [
	["POST", "/patches", { ...NOTE, number: "3.2" }],
	["PATCH", "/patches/3.0", { ...NOTE, number: "3.0" }],
	["PATCH", "/patches/3.1", { ...NOTE, number: "3.1" }],
	["PATCH", "/staff/patches/3.0/state", { visible: false }],
	["PATCH", "/staff/patches/3.0/state", { pinned: true }],
	["PATCH", "/staff/patches/3.1/state", { visible: true }],
] as const;

let player: TestUser;
let mod: TestUser;
let admin: TestUser;
/** The feed post of patch 3.0, which carries its comments. */
let feedPostId: string;

beforeAll(async () => {
	await mongoose.connection.asPromise();
	player = await makeUser();
	mod = await makeUser("mod");
	admin = await makeUser("admin");
}, 60_000);

/** Patch 3.0 published, with one comment, and patch 3.1 still a draft. */
beforeEach(async () => {
	await Promise.all([
		BlogPostModel.deleteMany({}),
		CommentModel.deleteMany({}),
		PatchModel.deleteMany({}),
		PostModel.deleteMany({}),
		ServerLogModel.deleteMany({}),
	]);
	const patch = await PatchModel.create({
		authorId: admin.id,
		content: "Old notes",
		number: "3.0",
		publishedAt: new Date("2024-01-01T00:00:00Z"),
		title: "Launch",
		visible: true,
	});
	const post = await PostModel.create({
		kind: "patch",
		refId: String(patch._id),
		refType: "Patch",
	});
	feedPostId = String(post._id);
	await PatchModel.updateOne({ _id: patch._id }, { feedPostId: post._id });
	await CommentModel.create({
		authorId: player.id,
		message: "Great patch",
		postId: post._id,
	});
	await PatchModel.create({ content: "Draft notes", number: "3.1" });
});

afterAll(tearDown, 60_000);

const patches = () => PatchModel.find({}).sort("number").lean();

describe("patch notes take no writes", () => {
	test("create, edit, publish and pin: 403 PATCH_NOTES_ARCHIVED for an admin", async () => {
		const before = await patches();
		for (const [method, path, body] of WRITES) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call(method, path, admin, body);
			expect({ code: await errorCode(res), path, status: res.status }).toEqual({
				code: PATCH_NOTES_ARCHIVED,
				path,
				status: 403,
			});
		}
		expect(await patches()).toEqual(before);
		expect(await PostModel.countDocuments({})).toBe(1);
		expect(await staffLogs()).toHaveLength(0);
	});

	test("the answer says where the updates are", async () => {
		const res = await call("POST", "/patches", admin, {});
		expect(await res.text()).toContain(RELEASES_URL);
	});

	test("signed out 401; players and mods are refused by their role", async () => {
		for (const [method, path, body] of WRITES) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await call(method, path, null, body)).status).toBe(401);
			for (const user of [player, mod]) {
				// biome-ignore lint/performance/noAwaitInLoops: one request at a time
				const res = await call(method, path, user, body);
				expect(res.status).toBe(403);
				expect(await errorCode(res)).not.toBe(PATCH_NOTES_ARCHIVED);
			}
		}
	});

	test("a new comment is refused; the old ones stay", async () => {
		const path = `/posts/${feedPostId}/comments`;
		for (const user of [player, admin]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call("POST", path, user, { content: "Me too" });
			expect(res.status).toBe(403);
			expect(await errorCode(res)).toBe(PATCH_NOTES_ARCHIVED);
		}
		for (const user of [null, player]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call("GET", path, user);
			expect(res.status).toBe(200);
			const page = (await res.json()) as {
				items: { message?: string }[];
				rules: { canReply: boolean; closed: boolean };
			};
			expect(page.items).toHaveLength(1);
			expect(page.rules).toMatchObject({ canReply: false, closed: true });
		}
	});
});

describe("the archive stays readable", () => {
	test("the note, the list and the RSS feed", async () => {
		const note = await call("GET", "/patches/3.0", null);
		expect(note.status).toBe(200);
		expect(await note.json()).toMatchObject({
			patch: { feedPostId, number: "3.0", title: "Launch" },
		});
		const list = await call("GET", "/patches", null);
		expect(await list.json()).toMatchObject({
			published: [{ number: "3.0" }],
		});
		const rss = await call("GET", "/rss/patches", null);
		expect(rss.status).toBe(200);
		expect(await rss.text()).toContain("/patches/3.0");
	});
});

describe("blog posts are not affected", () => {
	test("create, edit, publish and comment all work", async () => {
		const created = await call("POST", "/blog", admin, {
			content: "Hello",
			title: "News",
			visible: false,
		});
		expect(created.status).toBe(201);
		const { id } = (await created.json()) as { id: string };

		const edited = await call("PATCH", `/blog/${id}`, admin, {
			content: "Hello again",
			title: "News",
			visible: false,
		});
		expect(edited.status).toBe(200);

		const published = await call("PATCH", `/staff/blog/${id}/state`, admin, {
			visible: true,
		});
		expect(published.status).toBe(200);
		expect(await published.json()).toMatchObject({ firstPublish: true });

		const stored = await BlogPostModel.findById(id).lean();
		expect(stored?.content).toBe("Hello again");
		const path = `/posts/${String(stored?.feedPostId)}/comments`;
		const comment = await call("POST", path, player, { content: "Nice" });
		expect(comment.status).toBe(201);
		const page = (await (await call("GET", path, player)).json()) as {
			items: unknown[];
			rules: { canReply: boolean; closed: boolean };
		};
		expect(page.items).toHaveLength(1);
		expect(page.rules).toMatchObject({ canReply: true, closed: false });
	});
});
