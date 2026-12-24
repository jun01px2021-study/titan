// New replies since the last visit (#1231): the count on the thread's card in
// the forum, the button at the top of the thread that goes to the first one,
// also when it is on a later page of a long thread, and nothing left to count
// once the thread was opened.
import { expect, type Page, test } from "@playwright/test";

import { runId } from "../flows/helpers";
import {
	fillThread,
	newReply,
	newThread,
	threadPath,
} from "../social-proof/forum-kit";
import { SLOW } from "../social-proof/kit";
import { enter, shoot } from "./kit";

/** More than one page of replies (50). */
const MANY = 55;

const card = (page: Page, title: string) =>
	page.locator("article").filter({
		has: page.getByRole("link", { exact: true, name: title }),
	});

/** Opens the thread and waits until the site has saved the visit. */
async function visit(page: Page, id: string): Promise<void> {
	const saved = page.waitForResponse(
		(got) =>
			got.request().method() === "POST" &&
			got.url().endsWith(`/api/forum/threads/${id}/view`)
	);
	await page.goto(threadPath(id));
	expect((await saved).status()).toBe(200);
}

test("a thread says how many replies are new and goes to the first (#1231)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const run = runId();
	const title = `Which map first ${run}`;
	const author = await enter(browser, "user2");
	const { context, page } = await enter(browser, "user");
	const id = await newThread(author.api, title);
	fillThread(id, MANY, 1);

	await test.step("nothing is new on a first visit", async () => {
		await page.goto("/forum/recent");
		await expect(card(page, title)).toBeVisible(SLOW);
		await expect(card(page, title)).not.toContainText("new repl");
		await visit(page, id);
		await expect(page.getByRole("button", { name: "new repl" })).toHaveCount(0);
	});

	const first = await newReply(author.api, id, `Dustbowl first. (${run})`);
	await newReply(author.api, id, `Then Badwater. (${run})`);
	await newReply(author.api, id, `And Upward last. (${run})`);

	await test.step("the card counts them", async () => {
		await page.goto("/forum/recent");
		await expect(card(page, title)).toContainText("3 new replies", SLOW);
		await shoot(page, "1231-card", card(page, title));
	});

	await test.step("the thread leads to the first one", async () => {
		await visit(page, id);
		const jump = page.getByRole("button", {
			name: "3 new replies, jump to the first",
		});
		await expect(jump).toBeVisible(SLOW);
		await shoot(page, "1231-thread", jump);
		const reply = page.locator(`li[id="comment-${first}"]`);
		// On the second page of replies: not there yet.
		await expect(reply).toHaveCount(0);
		await jump.click();
		await expect(reply).toBeInViewport(SLOW);
		await shoot(page, "1231-first-new", reply);
	});

	await test.step("read now: the count is gone", async () => {
		await page.goto("/forum/recent");
		await expect(card(page, title)).toBeVisible(SLOW);
		await expect(card(page, title)).not.toContainText("new repl");
	});
	await context.close();
	await author.context.close();
});
