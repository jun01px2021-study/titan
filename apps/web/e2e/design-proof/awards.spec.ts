// Awards (#172): a player pays gems to put one on somebody else's post or
// forum thread, everyone sees it, and the list says who gave it.
import { expect, test } from "@playwright/test";

import { clickUntil, me, runId } from "../flows/helpers";
import { newThread, threadPath } from "../social-proof/forum-kit";
import { SLOW, write } from "../social-proof/kit";
import { dialogWith, enter, shoot } from "./kit";

const PRICE = 50;
const BADGE = "Awards: 1 Nice. See who gave them";

test("a player gives an award to a post and to a thread", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const run = runId();
	const author = await enter(browser, "user2");
	const giver = await enter(browser, "user");
	const giverName = (await me(giver.api)).user.name;
	const { post } = await write<{ post: { id: string } }>(
		author.api,
		"POST",
		"/api/social/posts",
		{ content: `First clear of the expert tour, thank you all ${run}` }
	);
	const threadId = await newThread(author.api, `Expert tour tips ${run}`);

	const places = [
		{ menu: "Post actions", path: `/activity/${post.id}`, what: "post" },
		{
			menu: "Thread actions",
			path: threadPath(threadId),
			what: "thread",
		},
	] as const;
	for (const { menu, path, what } of places) {
		await test.step(`award on a ${what}`, async () => {
			const { api, page } = giver;
			const before = (await me(api)).balances.gems;
			await page.goto(path);
			const row = page.getByRole("menuitem", { name: "Give an award" });
			await clickUntil(
				page.getByRole("button", { exact: true, name: menu }).first(),
				row
			);
			await row.click();
			const picker = page.getByRole("dialog", { name: "Give an award" });
			await expect(picker.getByRole("listitem")).toHaveCount(5);
			await shoot(page, `172-${what}-pick`);
			await picker.getByRole("button", { name: /^Nice/ }).click();
			const question = dialogWith(page, /Give the Nice award for .*50 gems/u);
			await expect(question).toBeVisible();
			await shoot(page, `172-${what}-confirm`);
			await question.getByRole("button", { exact: true, name: "Give" }).click();
			await expect(page.getByText("You gave the Nice award")).toBeVisible();
			expect((await me(api)).balances.gems).toBe(before - PRICE);

			// Everyone sees it, also after a fresh load, and who gave it.
			await author.page.goto(path);
			const badge = author.page.getByRole("button", { name: BADGE }).first();
			await expect(badge).toBeVisible(SLOW);
			await shoot(author.page, `172-${what}-award`, badge);
			const givers = author.page.getByRole("dialog", { name: "Awards" });
			await clickUntil(badge, givers);
			await expect(givers.getByText(giverName).first()).toBeVisible();
			await shoot(author.page, `172-${what}-givers`);
			await author.page.keyboard.press("Escape");

			// Nobody gives one to themselves.
			await author.page.reload();
			const copy = author.page.getByRole("menuitem").first();
			await clickUntil(
				author.page.getByRole("button", { exact: true, name: menu }).first(),
				copy
			);
			await expect(
				author.page.getByRole("menuitem", { name: "Give an award" })
			).toHaveCount(0);
		});
	}
	await author.context.close();
	await giver.context.close();
});
