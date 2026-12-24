// Community writers on the staff side (/api/social/staff/blog-drafts and
// /blog-writers, #232): mods read, admins decide and give the role; a post
// goes on the blog once, under its writer's name; a turned down one carries a
// reason. What a writer may do is in blog-drafts.test.ts.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	BLOG_DRAFTS_HREF,
	BLOG_DRAFTS_PATH,
	BLOG_DRAFTS_STAFF_PATH,
	BLOG_WRITERS_PATH,
	blogDraftHref,
	BLOG_DRAFT_ERROR_CODES as CODES,
} from "@hype/contracts/blog-drafts";
import type {
	BlogDraft,
	BlogDraftResponse,
	BlogWriterList,
	StaffBlogDraft,
	StaffBlogDraftPage,
} from "@hype/contracts/blog-drafts-schemas";
import type { StaffQueues } from "@hype/contracts/staff-queues";

import { writerPostAlert } from "../../services/social/blog-drafts-alert";
import {
	call,
	db,
	errorCode,
	staffLogs as logs,
	makeUser,
	type TestUser,
	tearDown,
} from "../../testing/staff-events-news-harness";

const {
	BlogDraftModel,
	BlogPostModel,
	BlogWriterModel,
	mongoose,
	NotificationModel,
	PostModel,
	ServerLogModel,
} = db;

const BODY = {
	banner: "",
	content: "Hello **world**",
	patchNumber: "",
	title: "My first post",
};
const NOBODY = "0123456789abcdef01234567";

const staffUrl = (id: string, action?: "publish" | "reject") =>
	[BLOG_DRAFTS_STAFF_PATH, id, ...(action ? [action] : [])].join("/");
const writerUrl = (userId: string) => `${BLOG_WRITERS_PATH}/${userId}`;

const read = async <T>(res: Response, status = 200): Promise<T> => {
	expect(res.status).toBe(status);
	return (await res.json()) as T;
};

const refused = async (res: Response, status: number, code?: string) => {
	expect(res.status).toBe(status);
	if (code) {
		expect(await errorCode(res)).toBe(code);
	}
};

const submit = async (id: string) => {
	const { submittedAt } = await read<BlogDraft>(
		await call("POST", `${BLOG_DRAFTS_PATH}/${id}/submit`, writer)
	);
	return submittedAt ?? "";
};

/** A new draft of the writer. */
const draft = async (title = BODY.title) => {
	const { id } = await read<BlogDraft>(
		await call("POST", BLOG_DRAFTS_PATH, writer, { ...BODY, title }),
		201
	);
	return id;
};

/** A post of the writer that waits for staff. */
const sent = async (title?: string) => {
	const id = await draft(title);
	return { id, submittedAt: await submit(id) };
};

const queue = async (user: TestUser, query = "") =>
	read<StaffBlogDraftPage>(
		await call("GET", `${BLOG_DRAFTS_STAFF_PATH}${query}`, user)
	);

const notices = (userId: string) =>
	NotificationModel.find({ recipientId: userId }).sort({ _id: 1 }).lean();

let admin: TestUser;
let mod: TestUser;
let player: TestUser;
let writer: TestUser;

beforeAll(async () => {
	await mongoose.connection.asPromise();
	admin = await makeUser("admin");
	mod = await makeUser("mod");
	player = await makeUser();
}, 60_000);

beforeEach(async () => {
	await Promise.all([
		BlogDraftModel.deleteMany({}),
		BlogPostModel.deleteMany({}),
		BlogWriterModel.deleteMany({}),
		NotificationModel.deleteMany({}),
		PostModel.deleteMany({}),
		ServerLogModel.deleteMany({}),
	]);
	// A new writer each time: sending is limited per player.
	writer = await makeUser();
	await BlogWriterModel.create({ steamId: writer.steamId, userId: writer.id });
});

afterAll(tearDown, 60_000);

describe("who may do what", () => {
	test("reading: signed out 401, player 403, mod and admin 200", async () => {
		const { id } = await sent();
		for (const path of [
			BLOG_DRAFTS_STAFF_PATH,
			staffUrl(id),
			BLOG_WRITERS_PATH,
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await call("GET", path, null)).status).toBe(401);
			expect((await call("GET", path, player)).status).toBe(403);
			expect((await call("GET", path, mod)).status).toBe(200);
			expect((await call("GET", path, admin)).status).toBe(200);
		}
	});

	test("deciding and the role: player and mod 403, nothing changes", async () => {
		const { id, submittedAt } = await sent();
		const requests = [
			["POST", staffUrl(id, "publish")],
			["POST", staffUrl(id, "reject")],
			["PUT", writerUrl(player.id)],
			["DELETE", writerUrl(writer.id)],
		] as const;
		for (const [method, path] of requests) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const signedOut = await call(method, path, null);
			expect(signedOut.status).toBe(401);
			for (const user of [player, mod]) {
				// biome-ignore lint/performance/noAwaitInLoops: one request at a time
				const res = await call(method, path, user, {
					reason: "Not for us",
					submittedAt,
				});
				expect(res.status).toBe(403);
			}
		}
		expect((await BlogDraftModel.findById(id).lean())?.status).toBe("review");
		expect(await BlogPostModel.countDocuments({})).toBe(0);
		expect(await BlogWriterModel.countDocuments({})).toBe(1);
		expect(await logs()).toHaveLength(0);
	});
});

describe("the role", () => {
	test("giving it lets a player write, once, with one log row", async () => {
		const ana = await makeUser();
		await refused(await call("POST", BLOG_DRAFTS_PATH, ana, BODY), 403);
		expect(
			await read<{ writer: boolean }>(
				await call("PUT", writerUrl(ana.id), admin)
			)
		).toEqual({ writer: true });
		await read(await call("PUT", writerUrl(ana.id), admin));

		await read(await call("POST", BLOG_DRAFTS_PATH, ana, BODY), 201);
		expect(await BlogWriterModel.countDocuments({ userId: ana.id })).toBe(1);
		// The second request changed nothing: only the general staff log has it.
		const given = (await logs()).filter(({ message }) =>
			String(message).includes("the writer role")
		);
		expect(given).toHaveLength(1);
		expect(await notices(ana.id)).toMatchObject([
			{ payload: { href: BLOG_DRAFTS_HREF }, type: "blog.writer_added" },
		]);
		const { items } = await read<BlogWriterList>(
			await call("GET", BLOG_WRITERS_PATH, mod)
		);
		expect(items[0]).toMatchObject({
			grantedBy: { id: admin.id, name: admin.name },
			user: { id: ana.id, name: ana.name, steamId: ana.steamId },
		});
	});

	test("taking it away stops writing; twice is a 404", async () => {
		await read(await call("DELETE", writerUrl(writer.id), admin));
		await refused(
			await call("POST", BLOG_DRAFTS_PATH, writer, BODY),
			403,
			CODES.notAWriter
		);
		expect(await logs()).toHaveLength(1);
		expect(await notices(writer.id)).toMatchObject([
			{ type: "blog.writer_removed" },
		]);
		await refused(
			await call("DELETE", writerUrl(writer.id), admin),
			404,
			"NOT_FOUND"
		);
	});

	test("a player that does not exist is a 404", async () => {
		await refused(
			await call("PUT", writerUrl(NOBODY), admin),
			404,
			CODES.playerNotFound
		);
		expect(await BlogWriterModel.countDocuments({})).toBe(1);
	});
});

describe("the queue", () => {
	test("a draft that was not sent stays with its writer", async () => {
		const id = await draft();
		const stamp = { submittedAt: new Date().toISOString() };
		expect((await queue(admin)).items).toEqual([]);
		await refused(await call("GET", staffUrl(id), admin), 404);
		await refused(
			await call("POST", staffUrl(id, "publish"), admin, stamp),
			404
		);
		await refused(
			await call("POST", staffUrl(id, "reject"), admin, {
				...stamp,
				reason: "Not for us",
			}),
			404
		);
		await refused(
			await call("GET", `${BLOG_DRAFTS_STAFF_PATH}?status=draft`, admin),
			400
		);
		expect(await BlogPostModel.countDocuments({})).toBe(0);
	});

	test("waiting posts come oldest first, with their text and a count", async () => {
		const first = await sent("First");
		const second = await sent("Second");
		const page = await queue(mod, "?limit=1");
		expect(page.items.map((item) => item.id)).toEqual([first.id]);
		expect(page.items[0]).not.toHaveProperty("content");
		const next = await queue(
			mod,
			`?limit=1&cursor=${encodeURIComponent(page.nextCursor ?? "")}`
		);
		expect(next).toMatchObject({
			items: [{ author: { id: writer.id }, id: second.id }],
			nextCursor: null,
		});

		const detail = await read<StaffBlogDraft>(
			await call("GET", staffUrl(first.id), mod)
		);
		expect(detail.html).toContain("<strong>world</strong>");
		const queues = await read<StaffQueues>(
			await call("GET", "/api/admin/queues", mod)
		);
		expect(queues.writerPosts).toBe(2);
	});

	test("the Discord alert names the post and links to the queue", () => {
		expect(writerPostAlert("My post", "Ana")).toMatchObject({
			description: "My post",
			path: "/admin/writers",
			title: "New blog post to review from Ana",
		});
	});
});

describe("publishing", () => {
	test("one post on the blog, under the writer's name", async () => {
		const { id, submittedAt } = await sent();
		const { blogPostId } = await read<{ blogPostId: string }>(
			await call("POST", staffUrl(id, "publish"), admin, { submittedAt })
		);
		const { blog } = await read<{
			blog: { author: { name: string } | null; title: string };
		}>(await call("GET", `/api/social/blog/${blogPostId}`, null));
		expect(blog.title).toBe(BODY.title);
		expect(blog.author?.name).toBe(writer.name);

		const post = await BlogPostModel.findById(blogPostId).lean();
		expect(post).toMatchObject({ pinned: false, visible: true });
		expect(String(post?.authorId)).toBe(writer.id);
		expect(await PostModel.countDocuments({ refId: blogPostId })).toBe(1);
		expect(await logs()).toHaveLength(1);
		expect(await notices(writer.id)).toMatchObject([
			{
				payload: { href: `/blog/${blogPostId}` },
				type: "blog.draft_published",
			},
		]);
		expect((await queue(mod, "?status=published")).items).toMatchObject([
			{ blogPostId, decidedBy: { id: admin.id }, id },
		]);

		await refused(
			await call("POST", staffUrl(id, "publish"), admin, { submittedAt }),
			409,
			CODES.notWaiting
		);
		await refused(
			await call("POST", staffUrl(id, "reject"), admin, {
				reason: "Too late",
				submittedAt,
			}),
			409,
			CODES.notWaiting
		);
		expect(await BlogPostModel.countDocuments({})).toBe(1);
	});

	test("two admins at once make one post", async () => {
		const { id, submittedAt } = await sent();
		const results = await Promise.all(
			[1, 2].map(() =>
				call("POST", staffUrl(id, "publish"), admin, { submittedAt })
			)
		);
		expect(results.map((res) => res.status).sort((a, b) => a - b)).toEqual([
			200, 409,
		]);
		expect(await BlogPostModel.countDocuments({})).toBe(1);
	});

	test("a text sent again after staff read it is not published", async () => {
		const { id, submittedAt } = await sent();
		await read(
			await call("POST", `${BLOG_DRAFTS_PATH}/${id}/withdraw`, writer)
		);
		await refused(
			await call("POST", staffUrl(id, "publish"), admin, { submittedAt }),
			404
		);
		await read(
			await call("PATCH", `${BLOG_DRAFTS_PATH}/${id}`, writer, {
				...BODY,
				content: "Swapped",
			})
		);
		await submit(id);
		await refused(
			await call("POST", staffUrl(id, "publish"), admin, { submittedAt }),
			409,
			CODES.notWaiting
		);
		expect(await BlogPostModel.countDocuments({})).toBe(0);
	});
});

describe("turning down", () => {
	test("needs a reason", async () => {
		const { id, submittedAt } = await sent();
		for (const reason of [undefined, "", "  a  ", "x".repeat(501)]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call("POST", staffUrl(id, "reject"), admin, {
				reason,
				submittedAt,
			});
			expect(res.status).toBe(400);
		}
		expect((await BlogDraftModel.findById(id).lean())?.status).toBe("review");
	});

	test("the writer reads the reason, changes the post and sends it again", async () => {
		const { id, submittedAt } = await sent();
		const reason = "Please add a source.";
		await read(
			await call("POST", staffUrl(id, "reject"), admin, { reason, submittedAt })
		);
		const own = await read<BlogDraftResponse>(
			await call("GET", `${BLOG_DRAFTS_PATH}/${id}`, writer)
		);
		expect(own.draft).toMatchObject({
			rejectReason: reason,
			status: "rejected",
		});
		const [notice] = await notices(writer.id);
		expect(notice).toMatchObject({
			payload: { href: blogDraftHref(id) },
			type: "blog.draft_rejected",
		});
		expect(notice?.message).toContain(reason);
		expect(await logs()).toHaveLength(1);
		expect(await BlogPostModel.countDocuments({})).toBe(0);
		expect((await queue(mod, "?status=rejected")).items).toMatchObject([
			{ id, rejectReason: reason },
		]);

		await read(
			await call("PATCH", `${BLOG_DRAFTS_PATH}/${id}`, writer, {
				...BODY,
				content: "With a source",
			})
		);
		await submit(id);
		expect((await queue(mod)).items).toMatchObject([
			{ id, rejectReason: null },
		]);
	});
});
