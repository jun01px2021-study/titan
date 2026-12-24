// Four forum and block features walked on a desktop and a phone, with
// pictures: editing your own reply (#1230), the order of the replies and Jump
// to latest (#1237), a reply marked as the answer (#1238), and a blocked
// player gone from the forum lists, an open chat and their profile (#1313).
import { expect, test } from "@playwright/test";

import { ROLE_USERS, type SessionRole } from "../env";
import { type Api, me, openSession, runId } from "../flows/helpers";
import {
	blockPlayer,
	card,
	centre,
	fillThread,
	type Look,
	look,
	menuRow,
	newReply,
	newThread,
	openMenu,
	pick,
	refusal,
	replyRow,
	sortReplies,
	threadPath,
	titleMark,
} from "./forum-kit";
import {
	onlyLocal,
	pressToOpen,
	SLOW,
	WIDTHS,
	type Width,
	write,
	writtenAnHourAgo,
} from "./kit";

const EDITED = /^Edited /;
const ANY_SORT = /[?&]sort=/;
const NEWEST = /[?&]sort=newest/;
const TOP = /[?&]sort=top/;
const SOLVED_PAGE = /\/forum\/solved$/;
/** Above 20 replies "Jump to latest" shows; one page has 50. */
const LONG = 25;
const LONGER = 55;
const LIKED = 12;

interface Asked {
	id: string;
	reply: string;
	title: string;
	width: Width;
	words: string;
}

test("you edit your own reply until the thread closes (#1230)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	onlyLocal();
	const run = runId();
	const mod = await openSession(browser, "mod");
	const admin = await openSession(browser, "admin");
	const user2 = await openSession(browser, "user2");
	const threadId = await newThread(mod.api, `Payload tips ${run}`);
	const theirs = await newReply(mod.api, threadId, `Push together. (${run})`);
	const walks: { first: string; id: string; next: string; width: Width }[] = [];
	for (const width of WIDTHS) {
		const first = `Stay on the kart, ${width}. (${run})`;
		const id = await newReply(user2.api, threadId, first);
		const next = `Stay on the cart, ${width}. (${run})`;
		walks.push({ first, id, next, width });
	}
	// Within two minutes of writing, an edit is a quick fix without a label.
	writtenAnHourAgo(
		ROLE_USERS.user2,
		walks.map(({ id }) => ["ForumCommentModel", id] as const)
	);

	const screens: { id: string; next: string; screen: Look }[] = [];
	for (const { first, id, next, width } of walks) {
		await test.step(`edit it, ${width}`, async () => {
			const screen = await look(browser, "user2", width);
			const { page } = screen;
			screens.push({ id, next, screen });
			await page.goto(threadPath(threadId));
			await openMenu(screen, theirs);
			await expect(menuRow(screen, "Edit")).toHaveCount(0);

			await page.reload();
			const row = replyRow(screen, id);
			await expect(row).toContainText(first, SLOW);
			await expect(row.getByRole("button", { name: EDITED })).toHaveCount(0);
			await pick(screen, id, "Edit");
			const dialog = page.getByRole("dialog", { name: "Edit comment" });
			const editor = dialog.getByRole("textbox", { name: "Comment" });
			await expect(editor).toContainText(first, SLOW);
			await screen.shoot("forum-edit-editor");
			await editor.fill(next);
			await screen.press(
				dialog.getByRole("button", { exact: true, name: "Save" })
			);
			await expect(dialog).toHaveCount(0, SLOW);

			const saved = async () => {
				await expect(row).toContainText(next, SLOW);
				await expect(row).not.toContainText(first);
				await expect(
					row.getByRole("button", { name: EDITED }).locator("time[datetime]")
				).toBeVisible(SLOW);
			};
			await saved();
			await page.reload();
			await saved();
			await centre(row);
			await screen.shoot("forum-edited");
		});
	}
	expect(
		await refusal(user2.api, "PATCH", `/api/forum/comments/${theirs}`, {
			content: "Not mine to change.",
		})
	).toBe("403 FORBIDDEN");

	const closings = [
		{
			change: { locked: true },
			code: "THREAD_LOCKED",
			mark: "Locked",
			note: "This thread is locked. No further replies allowed.",
		},
		{
			change: { archived: true },
			code: "THREAD_ARCHIVED",
			mark: "Archived",
			note: "This thread is archived. It is read-only.",
		},
	];
	for (const { change, code, mark, note } of closings) {
		await test.step(`${mark}: read-only`, async () => {
			await write(
				admin.api,
				"PATCH",
				`/api/forum/staff/threads/${threadId}`,
				change
			);
			for (const { id, next, screen } of screens) {
				const { page } = screen;
				await page.goto(threadPath(threadId));
				await expect(titleMark(screen, mark)).toBeVisible(SLOW);
				const said = page.getByText(note, { exact: true });
				await expect(said).toBeVisible(SLOW);
				await expect(page.locator("#reply-input")).toHaveCount(0);
				await centre(said);
				await screen.shoot(`forum-${mark.toLowerCase()}`);
				// The same menu that had Edit a moment ago.
				await openMenu(screen, id);
				await expect(menuRow(screen, "Edit")).toHaveCount(0);
				expect(
					await refusal(user2.api, "PATCH", `/api/forum/comments/${id}`, {
						content: "Too late to change.",
					})
				).toBe(`403 ${code}`);
				await expect(replyRow(screen, id)).toContainText(next);
			}
		});
	}
});

test("replies sort in the address and jump to the latest (#1237)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	onlyLocal();
	const run = runId();
	const mod = await openSession(browser, "mod");
	const filled = async (many: number) => {
		const id = await newThread(mod.api, `Best of ${many} maps ${run}`);
		fillThread(id, many, LIKED);
		return id;
	};
	const long = threadPath(await filled(LONG));
	const longer = threadPath(await filled(LONGER));

	// Each width as another player: the site may remember a player's order.
	const roles: Record<Width, SessionRole> = { desktop: "admin", phone: "mod" };
	for (const width of WIDTHS) {
		await test.step(width, async () => {
			const screen = await look(browser, roles[width], width);
			const { page } = screen;
			const rows = page.locator('li[id^="comment-"]');
			const jump = page.getByText("Jump to latest", { exact: true });
			const startsWith = (n: number) =>
				expect(rows.first()).toContainText(`Answer ${n} of ${LONG}`, SLOW);
			const sortBy = (name: string) => sortReplies(screen, name);

			// Oldest first; the newest is loaded, so the page scrolls to it.
			await page.goto(long);
			await startsWith(1);
			await expect(page).not.toHaveURL(ANY_SORT);
			const newest = rows.filter({ hasText: `Answer ${LONG} of ${LONG}` });
			await expect(newest).toHaveCount(1);
			await expect(newest).not.toBeInViewport();
			await expect(async () => {
				await screen.press(jump);
				await expect(newest).toBeInViewport({ timeout: 5000 });
			}).toPass(SLOW);
			await screen.shoot("forum-jump-latest");

			await sortBy("Newest");
			await expect(page).toHaveURL(NEWEST, SLOW);
			await startsWith(LONG);
			// The latest is on top already.
			await expect(jump).toHaveCount(0);
			await page.reload();
			await expect(page).toHaveURL(NEWEST);
			await startsWith(LONG);
			await centre(page.getByRole("combobox", { name: "Sort replies" }));
			await screen.shoot("forum-sort-newest");

			await sortBy("Top");
			await expect(page).toHaveURL(TOP, SLOW);
			await startsWith(LIKED);
			await sortBy("Oldest");
			await expect(page).not.toHaveURL(ANY_SORT, SLOW);
			await startsWith(1);
			// The address alone brings the order back.
			await page.goto(`${long}?sort=top`);
			await startsWith(LIKED);
			await page.goto(`${long}?sort=newest`);
			await startsWith(LONG);

			// The newest is on the next page: its own page opens.
			await page.goto(longer);
			await expect(rows.first()).toContainText(`Answer 1 of ${LONGER}`, SLOW);
			const last = `Answer ${LONGER} of ${LONGER}`;
			await expect(rows.filter({ hasText: last })).toHaveCount(0);
			await screen.press(jump);
			await expect(page.locator("li[data-main-comment]")).toContainText(
				last,
				SLOW
			);
			await screen.shoot("forum-jump-page");
			await screen.context.close();
		});
	}
});

test("the author and staff mark a reply as the answer (#1238)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	onlyLocal();
	const run = runId();
	const author = await openSession(browser, "user2");
	const other = await openSession(browser, "user");
	const mod = await openSession(browser, "mod");
	const admin = await openSession(browser, "admin");
	const unsolved = `No sound since the update ${run}`;
	await newThread(author.api, unsolved);
	const asked: Asked[] = [];
	for (const width of WIDTHS) {
		const title = `Game will not start, ${width} ${run}`;
		const id = await newThread(author.api, title);
		await newReply(admin.api, id, `Same here. (${run})`);
		const words = `Verify the game files, ${width}. (${run})`;
		const reply = await newReply(mod.api, id, words);
		asked.push({ id, reply, title, width, words });
	}
	// Right under the first post, whatever its place among the replies.
	const pinned = ({ page }: Look) =>
		page.locator('article + section[aria-labelledby="answer-title"]');
	const expectAnswer = async (screen: Look, { reply, words }: Asked) => {
		await expect(pinned(screen)).toContainText(words, SLOW);
		await expect(
			replyRow(screen, reply).getByText("Answer", { exact: true })
		).toBeVisible();
		await expect(titleMark(screen, "Solved")).toBeVisible(SLOW);
	};
	const solvedPill = (screen: Look, title: string) =>
		card(screen, title).first().getByText("Solved", { exact: true });

	for (const thread of asked) {
		await test.step(`the author marks it, ${thread.width}`, async () => {
			const screen = await look(browser, "user2", thread.width);
			const { page } = screen;
			await page.goto(threadPath(thread.id));
			await expect(replyRow(screen, thread.reply)).toBeVisible(SLOW);
			await expect(pinned(screen)).toHaveCount(0);
			await pick(screen, thread.reply, "Mark as answer");
			await expectAnswer(screen, thread);
			await page.reload();
			await expectAnswer(screen, thread);
			await centre(pinned(screen));
			await screen.shoot("forum-answer");

			// The Solved filter of the forum.
			await page.goto("/forum/latest");
			await expect(solvedPill(screen, thread.title)).toBeVisible(SLOW);
			await expect(card(screen, unsolved).first()).toBeVisible();
			await expect(solvedPill(screen, unsolved)).toHaveCount(0);
			await screen.press(
				page
					.getByRole("navigation", {
						exact: true,
						name: thread.width === "phone" ? "Forum feeds" : "Forum",
					})
					.getByRole("link", { exact: true, name: "Solved" })
			);
			await expect(page).toHaveURL(SOLVED_PAGE, SLOW);
			await expect(solvedPill(screen, thread.title)).toBeVisible(SLOW);
			await expect(card(screen, unsolved)).toHaveCount(0);
			await screen.shoot("forum-solved-list");
			await screen.context.close();
		});
	}

	const [thread, stays] = asked;
	if (!(thread && stays)) {
		throw new Error("no threads were made");
	}
	await test.step("another player may not", async () => {
		expect(
			await refusal(
				other.api,
				"PUT",
				`/api/forum/threads/${thread.id}/answer`,
				{ commentId: null }
			)
		).toBe("403 FORBIDDEN");
	});
	await test.step("the author takes it back", async () => {
		const screen = await look(browser, "user2", "desktop");
		const { page } = screen;
		await page.goto(threadPath(thread.id));
		await expectAnswer(screen, thread);
		await pick(screen, thread.reply, "Remove as answer");
		await expect(pinned(screen)).toHaveCount(0, SLOW);
		await page.goto("/forum/solved");
		await expect(card(screen, stays.title)).toBeVisible(SLOW);
		await expect(card(screen, thread.title)).toHaveCount(0);
		await screen.context.close();
	});
	await test.step("staff mark it in a player's thread", async () => {
		const screen = await look(browser, "mod", "desktop");
		await screen.page.goto(threadPath(thread.id));
		await pick(screen, thread.reply, "Mark as answer");
		await expectAnswer(screen, thread);
		await screen.context.close();
	});
});

test("a blocked player leaves lists, chat and profile (#1313)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	onlyLocal();
	const run = runId();
	const viewer = await openSession(browser, "user2");
	const mod = await openSession(browser, "mod");
	const them = await openSession(browser, "modNew");
	const { profile, user } = await me(them.api);
	const blockPath = `/api/social/blocks/${profile.steamId}`;
	const unblock = () => write(viewer.api, "PUT", blockPath, { blocked: false });
	await unblock();

	const { body } = await viewer.api.get<{
		items: { id: string; name: string }[];
	}>("/api/forum/categories");
	const tag = body.items.find(({ name }) => name === "General Discussion");
	if (!tag) {
		throw new Error("no General Discussion category");
	}
	const theirs = `Their thread ${run}`;
	const control = `Someone else's thread ${run}`;
	await newThread(them.api, theirs, [tag.id]);
	await newThread(mod.api, control, [tag.id]);
	const { post } = await write<{ post: { id: string } }>(
		them.api,
		"POST",
		"/api/social/posts",
		{ content: `Good games tonight. (${run})` }
	);
	const say = (api: Api, message: string) =>
		write(api, "POST", "/api/chat/messages", { channel: "global", message });

	/** Both forum lists, with or without the blocked player's thread. */
	const expectLists = async (screen: Look, shown: boolean) => {
		for (const [name, path] of [
			["latest", "/forum/latest"],
			["category", `/forum/category/${tag.id}`],
		] as const) {
			await screen.page.goto(path);
			await expect(card(screen, control).first()).toBeVisible(SLOW);
			if (shown) {
				await expect(card(screen, theirs).first()).toBeVisible();
			} else {
				await expect(card(screen, theirs)).toHaveCount(0);
			}
			await screen.shoot(`block-${name}-${shown ? "shown" : "hidden"}`);
		}
	};

	try {
		for (const width of WIDTHS) {
			await test.step(width, async () => {
				const said = {
					control: `Anyone for a round, ${width}? ${run}`,
					late: `Still here, ${width} ${run}`,
					lateControl: `Joining now, ${width} ${run}`,
					theirs: `Count me in, ${width} ${run}`,
				};
				await say(mod.api, said.control);
				await say(them.api, said.theirs);
				const chat = await look(browser, "user2", width);
				await chat.page.goto("/chat?channel=global");
				const line = (words: string) =>
					chat.page.getByRole("log", { name: "Messages" }).getByText(words);
				await expect(line(said.control)).toBeVisible(SLOW);
				await expect(line(said.theirs)).toBeVisible();
				await chat.shoot("block-chat-shown");
				// Gone after a reload: the chat has to follow without one.
				const root = chat.page.locator("html");
				await root.evaluate((el) => {
					el.dataset.sameVisit = "yes";
				});

				const walk = await look(browser, "user2", width);
				const { page } = walk;
				await expectLists(walk, true);
				await page.goto(`/u/${profile.steamId}`);
				const postRow = page.locator(`[id="post-${post.id}"]`);
				await expect(postRow).toBeVisible(SLOW);
				await blockPlayer(walk, user.name);

				await test.step("the open chat hides them", async () => {
					await expect(line(said.theirs)).toHaveCount(0, SLOW);
					await expect(line(said.control)).toBeVisible();
					await say(them.api, said.late);
					await say(mod.api, said.lateControl);
					await expect(line(said.lateControl)).toBeVisible(SLOW);
					await expect(line(said.late)).toHaveCount(0);
					await expect(root).toHaveAttribute("data-same-visit", "yes");
					await chat.shoot("block-chat-hidden");
				});

				const notice = page.getByText(`You blocked ${user.name}.`);
				await expect(notice).toBeVisible(SLOW);
				await expect(postRow).toHaveCount(0);
				await expectLists(walk, false);
				await page.goto(`/u/${profile.steamId}`);
				await expect(notice).toBeVisible(SLOW);
				await expect(postRow).toHaveCount(0);
				await centre(notice);
				await walk.shoot("block-profile");

				await pressToOpen(
					walk,
					page
						.getByRole("button", { name: `Unblock ${user.name}` })
						.filter({ visible: true })
						.last(),
					postRow
				);
				await expect(notice).toHaveCount(0);
				await expect(line(said.theirs)).toBeVisible(SLOW);
				await expect(root).toHaveAttribute("data-same-visit", "yes");
				await expectLists(walk, true);
				await walk.context.close();
				await chat.context.close();
			});
		}
	} finally {
		await unblock();
	}
});
