// What the walks of post extras share (post-extras.spec.ts): posts, a poll
// written in the composer, a post's menu, and how a highlighted card looks.
import { expect, type Locator, type Page } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { type Api, me } from "../flows/helpers";
import { inDatabase } from "../two-step/kit";
import type { Look } from "./forum-kit";
import { pressToOpen, SLOW, write } from "./kit";

/** Newest first, so a new post is on the first page. */
export const FEED = "/feed/recent";
export const POSTS_API = "/api/social/posts";
const TINT = /(^|\s)bg-brand\/10(\s|$)/;
const NO_COLOUR = "rgba(0, 0, 0, 0)";

const START_EARLIER = `
	const { ObjectId } = db.mongoose.Types;
	const { matchedCount } = await db.PollModel.collection.updateOne(
		{ _id: new ObjectId(process.env.POLL_ID) },
		{ $set: { createdAt: new Date(Date.now() - 48 * 60 * 60_000) } }
	);
	if (matchedCount !== 1) {
		throw new Error("no poll " + process.env.POLL_ID);
	}
`;

export interface Poll {
	expired: boolean;
	id: string;
	myVote: string | null;
	options: { id: string; name: string; votes: number }[];
	resultsHidden?: boolean;
	totalVotes: number;
}

export const newPost = async (api: Api, content: string) =>
	(await write<{ post: { id: string } }>(api, "POST", POSTS_API, { content }))
		.post.id;

/** The status and error code of a POST that has to be refused. */
export async function refusedPost(
	api: Api,
	path: string,
	body: unknown
): Promise<string> {
	const res = await api.send<{ error?: { code: string } }>("POST", path, body);
	return `${res.status} ${res.body.error?.code}`;
}

export const postCard = (page: Page, id: string) =>
	page.locator(`main #post-${id}`);

/** The post's poll as the server tells it to this player. */
export async function pollOf(api: Api, postId: string): Promise<Poll> {
	const res = await api.get<{ post: { poll: Poll } }>(`${POSTS_API}/${postId}`);
	expect(res.status).toBe(200);
	return res.body.post.poll;
}

export const optionId = (poll: Poll, name: string): string => {
	const option = poll.options.find((o) => o.name === name);
	if (!option) {
		throw new Error(`no option ${name}`);
	}
	return option.id;
};

/** Presses Post in the composer `dialog`, which closes; the post's id. */
export async function sendPost(screen: Look, dialog: Locator): Promise<string> {
	const { page } = screen;
	const sent = page.waitForResponse(
		(res) =>
			res.request().method() === "POST" &&
			new URL(res.url()).pathname === POSTS_API
	);
	await screen.press(dialog.getByRole("button", { exact: true, name: "Post" }));
	// About once a week the posting rules come first.
	const agree = page.getByRole("button", { name: "Agree and post" });
	await expect(
		agree.or(page.getByText("Posted", { exact: true })).first()
	).toBeVisible(SLOW);
	if (await agree.isVisible()) {
		await screen.press(agree);
	}
	const answer = await sent;
	expect(answer.ok(), `${answer.status()}`).toBe(true);
	await expect(dialog).toBeHidden();
	return ((await answer.json()) as { post: { id: string } }).post.id;
}

/** Writes a post with a poll of one day in the composer; the post's id. */
export async function postPoll(
	screen: Look,
	words: string,
	question: string,
	options: string[]
): Promise<string> {
	const { page } = screen;
	const dialog = page.getByRole("dialog", { name: "New post" });
	const box = dialog.getByRole("textbox").first();
	await pressToOpen(
		screen,
		page.getByRole("button", { name: "Write a post" }),
		box
	);
	await screen.press(box);
	await page.keyboard.type(words);
	await screen.press(dialog.getByRole("button", { name: "Add poll" }));
	await dialog.getByRole("textbox", { name: "Poll question" }).fill(question);
	for (const [i, option] of options.entries()) {
		await dialog
			.getByRole("textbox", { exact: true, name: `Poll option ${i + 1}` })
			.fill(option);
	}
	const length = dialog.getByRole("combobox", { name: "Poll duration" });
	const day = page.getByRole("option", { exact: true, name: "1 day" });
	await pressToOpen(screen, length, day);
	await screen.press(day);
	await expect(length).toContainText("1 day");
	await screen.shoot("354-composer");
	return sendPost(screen, dialog);
}

/** Ends a poll of one day: as if it was started two days ago. */
export const endPoll = (pollId: string): string =>
	inDatabase("end the poll", START_EARLIER, {
		KEY: ROLE_USERS.user,
		POLL_ID: pollId,
	});

/** A row of a post's menu: a popup on desktop, a sheet on a phone. */
export const postRow = ({ page, width }: Look, name: string): Locator =>
	width === "phone"
		? page
				.getByRole("dialog", { name: "Post actions" })
				.getByRole("button", { exact: true, name })
		: page.getByRole("menuitem", { exact: true, name });

export const openPostMenu = (screen: Look, id: string) =>
	pressToOpen(
		screen,
		postCard(screen.page, id).getByRole("button", {
			exact: true,
			name: "Post actions",
		}),
		postRow(screen, "Copy link")
	);

/** The post's menu is open and has none of these rows; closes it. */
export async function expectNoRows(
	screen: Look,
	id: string,
	names: string[]
): Promise<void> {
	await openPostMenu(screen, id);
	for (const name of names) {
		await expect(postRow(screen, name)).toHaveCount(0);
	}
	await screen.page.keyboard.press("Escape");
	await expect(postRow(screen, "Copy link")).toHaveCount(0);
}

/** The line over the card and its tint, or neither of them. */
export async function expectHighlight(
	{ page }: Look,
	id: string,
	on: boolean
): Promise<void> {
	const post = postCard(page, id);
	const line = page.locator(`main [data-highlighted]:has(+ #post-${id})`);
	await expect(post).toBeVisible(SLOW);
	// A card under the mouse has a colour of its own, and the side bar opens.
	await page.mouse.move((page.viewportSize()?.width ?? 390) - 2, 2);
	if (on) {
		await expect(line).toHaveText("Highlighted", SLOW);
		await expect(post).toHaveClass(TINT);
		await expect(post).not.toHaveCSS("background-color", NO_COLOUR);
	} else {
		await expect(line).toHaveCount(0, SLOW);
		await expect(post).not.toHaveClass(TINT);
		await expect(post).toHaveCSS("background-color", NO_COLOUR);
	}
}

export const gemsOf = async (api: Api) => (await me(api)).balances.gems;
