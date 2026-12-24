// Edit history (#908) on a desktop and a phone: "Edited" on a post, a comment,
// a forum thread and a forum reply opens every version with the changed words
// marked, a staff edit carries the "Staff edit" badge and is in the staff log,
// a fix within two minutes shows nothing, and the history of a deleted post is
// for staff only.
import { expect, type Locator, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS } from "../env";
import { me, openSession, runId } from "../flows/helpers";
import {
	expectPlace,
	onlyLocal,
	openScreen,
	pressToOpen,
	SLOW,
	WIDTHS,
	write,
	writtenAnHourAgo,
} from "./kit";

const EDITED = /^Edited /;
const SHOWN_NOW = /Shown now/;
const ORIGINAL = /Original/;

interface History {
	deleted: boolean;
	versions: {
		current: boolean;
		editor: { name: string } | null;
		message: string;
		moderator: boolean;
		quick: boolean;
	}[];
}

/** The only changed word is `hour`; the rest is the same in every version. */
const text = (what: string, hour: string, run: string) =>
	`${what}: Payload at ${hour} tonight, run ${run}`;

test("edits of a post, a comment, a thread and a reply show their history (#908)", async ({
	browser,
	request,
}) => {
	test.setTimeout(420_000);
	onlyLocal();
	const run = runId();
	const author = await openSession(browser, "user");
	const other = await openSession(browser, "user2");
	const mod = await openSession(browser, "mod");
	const admin = await openSession(browser, "admin");
	const writer = await me(author.api);
	const boss = await me(admin.api);
	const historyPath = (type: string, id: string) =>
		`/api/social/history/${type}/${id}`;

	// 1. The four items. The post has a typo, fixed at once.
	const { post } = await write<{ post: { id: string } }>(
		author.api,
		"POST",
		"/api/social/posts",
		{ content: text("Post", "aight", run) }
	);
	const postPath = `/api/social/posts/${post.id}`;
	const { comment } = await write<{ comment: { id: string } }>(
		author.api,
		"POST",
		`${postPath}/comments`,
		{ content: text("Comment", "eight", run) }
	);
	const title = `Payload night ${run}`;
	const thread = await write<{ id: string }>(
		author.api,
		"POST",
		"/api/forum/threads",
		{ message: text("Thread", "eight", run), title }
	);
	const threadPath = `/api/forum/threads/${thread.id}`;
	const { comment: reply } = await write<{ comment: { id: string } }>(
		author.api,
		"POST",
		`${threadPath}/comments`,
		{ content: text("Reply", "eight", run) }
	);
	await write(author.api, "PATCH", postPath, {
		content: text("Post", "eight", run),
	});

	await test.step("a fix within two minutes shows no label", async () => {
		const page = await openScreen(browser, "user2", "desktop");
		await page.page.goto(`/activity/${post.id}`);
		const row = page.page.locator(`[id="post-${post.id}"]`).first();
		await expect(row).toContainText(text("Post", "eight", run), SLOW);
		await expect(row.getByRole("button", { name: EDITED })).toHaveCount(0);
		await page.context.close();
	});

	// 2. An hour later the author moves every one from eight to nine.
	writtenAnHourAgo(ROLE_USERS.user, [
		["PostModel", post.id],
		["ReplyModel", comment.id],
		["ForumThreadModel", thread.id],
		["ForumCommentModel", reply.id],
	]);
	await write(author.api, "PATCH", postPath, {
		content: text("Post", "nine", run),
	});
	await write(author.api, "PATCH", `/api/social/comments/${comment.id}`, {
		content: text("Comment", "nine", run),
	});
	await write(author.api, "PATCH", threadPath, {
		message: text("Thread", "nine", run),
		tagIds: [],
		title,
	});
	await write(author.api, "PATCH", `/api/forum/comments/${reply.id}`, {
		content: text("Reply", "nine", run),
	});

	await test.step("a player is not shown the quick fix, staff are", async () => {
		const seen = await other.api.get<History>(historyPath("post", post.id));
		expect(seen.status).toBe(200);
		expect(seen.body.versions.map((v) => v.message)).toEqual([
			text("Post", "eight", run),
			text("Post", "nine", run),
		]);
		const all = await mod.api.get<History>(historyPath("post", post.id));
		expect(all.body.versions.map((v) => [v.message, v.quick])).toEqual([
			[text("Post", "aight", run), true],
			[text("Post", "eight", run), false],
			[text("Post", "nine", run), false],
		]);
	});

	const items = [
		{
			at: `/activity/${post.id}`,
			name: "post",
			row: `[id="post-${post.id}"]`,
			title: "Post",
		},
		{
			at: `/activity/${post.id}`,
			name: "comment",
			row: `[id="comment-${comment.id}"]`,
			title: "Comment",
		},
		{
			at: `/forum/thread/${thread.id}`,
			name: "thread",
			row: "main",
			title: "Thread",
		},
		{
			at: `/forum/thread/${thread.id}`,
			name: "reply",
			row: `[id="comment-${reply.id}"]`,
			title: "Reply",
		},
	];
	/** The newest version is on top, with only the new hour marked. */
	const expectChange = async (
		version: Locator,
		from: string,
		to: string,
		name: string
	) => {
		await expect(version).toContainText(SHOWN_NOW);
		await expect(version).toContainText(name);
		await expect(version.locator("ins")).toHaveText(to);
		await expect(version.locator("del")).toHaveText(from);
	};

	// 3. Another player presses "Edited" on each of them.
	for (const width of WIDTHS) {
		const screen = await openScreen(browser, "user2", width);
		const { page } = screen;
		const dialog = page.getByRole("dialog", { name: "Edit history" });
		const versions = dialog.locator("ol > li");
		for (const item of items) {
			await test.step(`${item.name}, ${width}`, async () => {
				await page.goto(item.at);
				// A thread's own label comes before those of its replies.
				const label = page
					.locator(item.row)
					.first()
					.getByRole("button", { name: EDITED })
					.first();
				await pressToOpen(screen, label, dialog);
				await expect(dialog).toContainText(
					`Every version of this ${item.name}`
				);
				await expect(versions).toHaveCount(2, SLOW);
				await expectChange(versions.first(), "eight", "nine", writer.user.name);
				await expect(versions.last()).toContainText(ORIGINAL);
				await expect(versions.last()).toContainText(
					text(item.title, "eight", run)
				);
				await expect(dialog.getByText("Staff edit")).toHaveCount(0);
				await expectPlace(dialog, width);
				await screen.shoot(`history-${item.name}`);
			});
		}
		await page.context().close();
	}

	// 4. Staff change the thread and the reply. (Posts and comments can only be
	// edited by their author, and forum edits by others need an admin.)
	const refused = await mod.api.send("PATCH", threadPath, {
		message: text("Thread", "ten", run),
		tagIds: [],
		title,
	});
	expect(refused.status).toBe(403);
	await write(admin.api, "PATCH", threadPath, {
		message: text("Thread", "ten", run),
		tagIds: [],
		title,
	});
	await write(admin.api, "PATCH", `/api/forum/comments/${reply.id}`, {
		content: text("Reply", "ten", run),
	});
	for (const width of WIDTHS) {
		await test.step(`a staff edit has its badge, ${width}`, async () => {
			const screen = await openScreen(browser, "user2", width);
			const { page } = screen;
			const dialog = page.getByRole("dialog", { name: "Edit history" });
			const versions = dialog.locator("ol > li");
			for (const item of items.slice(2)) {
				await page.goto(item.at);
				await pressToOpen(
					screen,
					page
						.locator(item.row)
						.first()
						.getByRole("button", { name: EDITED })
						.first(),
					dialog
				);
				await expect(versions).toHaveCount(3, SLOW);
				await expectChange(versions.first(), "nine", "ten", boss.user.name);
				const badge = { exact: true };
				await expect(
					versions.first().getByText("Staff edit", badge)
				).toBeVisible();
				// Only on the staff edit, not on the author's own.
				await expect(dialog.getByText("Staff edit", badge)).toHaveCount(1);
				await screen.shoot(`history-moderator-${item.name}`);
			}
			await page.context().close();
		});
		await test.step(`the staff log has both edits, ${width}`, async () => {
			const screen = await openScreen(browser, "admin", width);
			const { page } = screen;
			await page.goto(`/admin/logs?q=${thread.id}`);
			await expect(
				page.getByText(`edited forum thread ${thread.id}`).first()
			).toBeVisible(SLOW);
			const line = page.getByText(`edited forum comment ${reply.id}`).first();
			await expect(line).toBeVisible();
			// The table is wider than a phone.
			await line.scrollIntoViewIfNeeded();
			await screen.shoot("history-staff-log");
			await page.context().close();
		});
	}

	// 5. A deleted post takes its history along, for everyone but staff.
	await write(author.api, "DELETE", postPath);
	const path = historyPath("post", post.id);
	expect((await other.api.get(path)).status).toBe(404);
	expect((await request.get(`${BASE_URL}${path}`)).status()).toBe(404);
	const kept = await mod.api.get<History>(path);
	expect(kept.status).toBe(200);
	expect(kept.body.deleted).toBe(true);
	expect(kept.body.versions).toHaveLength(3);
});
