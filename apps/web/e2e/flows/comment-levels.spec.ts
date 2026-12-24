// A conversation six replies deep (#1416): the post shows the start of it, and
// every reply has a page of its own with what it answers above it.
import { expect, type Page, type TestInfo, test } from "@playwright/test";

import { forceTheme, type Theme } from "../fixtures";
import { type Api, openSession, runId } from "./helpers";

const SIZES = [
	{ height: 900, width: 1440 },
	{ height: 1180, width: 820 },
	{ height: 844, width: 390 },
] as const;
const THEMES: readonly Theme[] = ["light", "dark"];

const LINES = [
	"Which map do you want to play tonight?",
	"Upward. It is never boring.",
	"Then I play Engineer on the last point.",
	"I bring the teleporter up for everyone.",
	"Good, I will be the Medic behind you.",
	"See you all there at eight.",
] as const;

/** Writes the post and its chain, two players in turn; the ids, top first. */
async function writeChain(first: Api, second: Api) {
	let post = "";
	// Five posts a minute for one player, over all tests.
	await expect(async () => {
		const made = await first.send<{ post: { id: string } }>(
			"POST",
			"/api/social/posts",
			{ content: `Game night, who is in? ${runId()}` }
		);
		expect(made.status).toBeLessThan(300);
		post = made.body.post.id;
	}).toPass({ intervals: [5000], timeout: 70_000 });
	const ids: string[] = [];
	for (const [at, content] of LINES.entries()) {
		const api = at % 2 === 0 ? second : first;
		await expect(async () => {
			const made = await api.send<{ comment: { id: string } }>(
				"POST",
				`/api/social/posts/${post}/comments`,
				{ content, replyTo: ids.at(-1) }
			);
			expect(made.status).toBe(201);
			ids.push(made.body.comment.id);
		}).toPass({ intervals: [5000], timeout: 70_000 });
	}
	return { ids, post };
}

const row = (page: Page, id: string) => page.locator(`#comment-${id}`);

async function shoot(page: Page, info: TestInfo, name: string) {
	// The page's opening motion ends.
	await page.waitForTimeout(600);
	await page.screenshot({ path: info.outputPath(`${name}.png`) });
}

for (const size of SIZES) {
	test(`six levels of replies, each with its own page (${size.width})`, async ({
		browser,
	}, info) => {
		test.setTimeout(240_000);
		const second = await openSession(browser, "user2");
		const { api, page } = await openSession(browser, "user");
		await page.setViewportSize(size);
		const { ids, post } = await writeChain(api, second.api);
		const [one = "", two = "", three = "", , , six = ""] = ids;

		// Under the post: the comment, two replies, then the way to the rest.
		await page.goto(`/activity/${post}`);
		await expect(row(page, one)).toContainText(LINES[0]);
		await expect(row(page, two)).toContainText(LINES[1]);
		await expect(row(page, three)).toContainText(LINES[2]);
		await expect(row(page, six)).toHaveCount(0);
		const more = page.getByRole("link", { name: "Show 3 more replies" });
		await more.click();
		await expect(page).toHaveURL(new RegExp(`/activity/reply/${three}`, "u"));
		await expect(row(page, six)).toContainText(LINES[5]);
		// Back is the post again, with the same rows.
		await page.goBack();
		await expect(page).toHaveURL(new RegExp(`/activity/${post}`, "u"));
		await expect(more).toBeVisible();

		// Each of the six opens on its own page, below all that it answers.
		for (const [at, id] of ids.entries()) {
			await page.goto(`/activity/reply/${id}`);
			await expect(row(page, id)).toHaveAttribute("data-main-comment", "");
			await expect(row(page, id)).toContainText(LINES[at] ?? "");
			for (const above of ids.slice(0, at)) {
				await expect(row(page, above)).toBeAttached();
			}
			await expect(page.locator(`#post-${post}`)).toBeAttached();
		}

		// No wider than the screen, however deep.
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth -
				document.documentElement.clientWidth
		);
		expect(over).toBeLessThanOrEqual(0);

		// Proof pictures for the issue.
		for (const theme of THEMES) {
			const { context, page: view } = await openSession(browser, "user");
			await forceTheme(view, theme);
			await view.setViewportSize(size);
			await view.goto(`/activity/${post}`);
			await expect(row(view, three)).toBeVisible();
			await shoot(view, info, `post-${size.width}-${theme}`);
			// Tall enough for the whole conversation.
			await view.setViewportSize({ height: 1500, width: size.width });
			await view.goto(`/activity/reply/${six}`);
			await expect(row(view, six)).toBeVisible();
			await shoot(view, info, `reply-6-${size.width}-${theme}`);
			await context.close();
		}
		await second.context.close();
	});
}
