// What the forum walks share: threads and replies written as a player, a long
// thread, and what a player presses in a thread or a forum list.
import { type Browser, expect, type Locator } from "@playwright/test";

import { ROLE_USERS, type SessionRole } from "../env";
import type { Api } from "../flows/helpers";
import { inDatabase } from "../two-step/kit";
import { openScreen, pressToOpen, type Screen, type Width, write } from "./kit";

/** MANY answers of KEY's player to THREAD_ID, a minute apart. */
const FILL_THREAD = `
	const { ObjectId } = db.mongoose.Types;
	const threadId = new ObjectId(process.env.THREAD_ID);
	const many = Number(process.env.MANY);
	const start = Date.now() - (many + 5) * 60_000;
	await db.ForumCommentModel.insertMany(
		Array.from({ length: many }, (_, i) => ({
			authorId: user._id,
			createdAt: new Date(start + i * 60_000),
			likeCount: i + 1 === Number(process.env.LIKED) ? 9 : 0,
			message: "Answer " + (i + 1) + " of " + many,
			steamId: user.steamId,
			threadId,
		}))
	);
	await db.ForumThreadModel.updateOne(
		{ _id: threadId },
		{ $inc: { commentCount: many } }
	);
`;

/** Fills a thread with `many` answers; number `liked` has the most likes. */
export function fillThread(id: string, many: number, liked: number): void {
	inDatabase("fill a thread", FILL_THREAD, {
		KEY: ROLE_USERS.user2,
		LIKED: String(liked),
		MANY: String(many),
		THREAD_ID: id,
	});
}

export interface Look extends Screen {
	width: Width;
}

export const look = async (
	browser: Browser,
	role: SessionRole,
	width: Width
): Promise<Look> => ({ ...(await openScreen(browser, role, width)), width });

export const threadPath = (id: string) => `/forum/thread/${id}`;

export const newThread = async (
	api: Api,
	title: string,
	tagIds: string[] = []
) =>
	(
		await write<{ id: string }>(api, "POST", "/api/forum/threads", {
			message: "What do you think about this one?",
			tagIds,
			title,
		})
	).id;

export const newReply = async (api: Api, threadId: string, content: string) =>
	(
		await write<{ comment: { id: string } }>(
			api,
			"POST",
			`/api/forum/threads/${threadId}/comments`,
			{ content }
		)
	).comment.id;

/** The status and error code of a write that has to be refused. */
export async function refusal(
	api: Api,
	method: "PATCH" | "PUT",
	path: string,
	body: unknown
): Promise<string> {
	const res = await api.send<{ error?: { code: string } }>(method, path, body);
	return `${res.status} ${res.body.error?.code}`;
}

export const centre = (on: Locator) =>
	on.evaluate((el) => el.scrollIntoView({ block: "center" }));

/** Presses this button away from the bar along the bottom of a phone. */
export async function pressAbove(
	{ page, press }: Screen,
	name: string | RegExp
): Promise<void> {
	const button = page.getByRole("button", { exact: true, name });
	await centre(button);
	await press(button);
}

export const replyRow = ({ page }: Look, id: string) =>
	page.locator(`li[id="comment-${id}"]`);

/** Beside the thread's title: "Locked", "Archived" or "Solved". */
export const titleMark = ({ page }: Look, name: string) =>
	page
		.getByRole("heading", { level: 1 })
		.getByLabel(name, { exact: true })
		.first();

/** A row of a reply's menu: a popup on desktop, a sheet on a phone. */
export const menuRow = ({ page, width }: Look, name: string) =>
	width === "phone"
		? page
				.getByRole("dialog", { name: "Comment actions" })
				.getByRole("button", { exact: true, name })
		: page.getByRole("menuitem", { exact: true, name });

export const openMenu = (screen: Look, id: string) =>
	pressToOpen(
		screen,
		replyRow(screen, id).getByRole("button", {
			exact: true,
			name: "Comment actions",
		}),
		menuRow(screen, "Copy link")
	);

export const pick = async (screen: Look, id: string, name: string) => {
	await openMenu(screen, id);
	await screen.press(menuRow(screen, name));
};

/** A thread's card in a forum list. */
export const card = ({ page }: Look, title: string) =>
	page.locator("article").filter({
		has: page.getByRole("link", { exact: true, name: title }),
	});

export async function sortReplies(screen: Look, name: string): Promise<void> {
	const { page } = screen;
	const option = page.getByRole("option", { exact: true, name });
	await pressToOpen(
		screen,
		page.getByRole("combobox", { name: "Sort replies" }),
		option
	);
	await screen.press(option);
}

/** Blocks the player whose profile is open, from its menu. */
export async function blockPlayer(screen: Look, name: string): Promise<void> {
	const { page, width } = screen;
	const block = page
		.getByRole(width === "phone" ? "button" : "menuitem", {
			exact: true,
			name: `Block ${name}`,
		})
		.first();
	await pressToOpen(
		screen,
		page
			.getByRole("button", { exact: true, name: `More for ${name}` })
			.filter({ visible: true })
			.first(),
		block
	);
	await expect(block).toBeEnabled();
	await screen.press(block);
	await screen.press(
		page
			.getByRole("alertdialog")
			.or(page.getByRole("dialog"))
			.filter({ hasText: `Block ${name}?` })
			.getByRole("button", { exact: true, name: "Block" })
	);
}
