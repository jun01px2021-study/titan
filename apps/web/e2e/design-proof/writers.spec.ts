// Community writers (#232): an admin gives the role, the writer sends a post,
// staff turn it down with a reason or put it on the blog.
import { expect, type Page, test } from "@playwright/test";

import { clickUntil, me, runId } from "../flows/helpers";
import { SLOW } from "../social-proof/kit";
import { dialogWith, enter, giveReason, shoot } from "./kit";

const REASON = "Please say which map this is about.";

async function send(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Send for review" }).click();
	await expect(page.getByRole("button", { name: "Take it back" })).toBeVisible(
		SLOW
	);
}

test("a writer's post goes to staff, back with a reason, and on the blog", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const title = `How we cleared the last wave ${runId()}`;
	const admin = await enter(browser, "admin");
	const writer = await enter(browser, "user2");
	const { name } = (await me(writer.api)).user;
	const staff = admin.page;
	const { page } = writer;

	await staff.goto("/admin/writers?show=writers");
	const picker = staff.getByRole("dialog", { name: "Add a writer" });
	await clickUntil(staff.getByRole("button", { name: "Add writer" }), picker);
	await picker
		.getByRole("textbox")
		.or(picker.getByRole("searchbox"))
		.fill(name);
	await picker.getByRole("button", { name }).first().click();
	const remove = staff.getByRole("button", { exact: true, name: "Remove" });
	await expect(remove).toBeVisible(SLOW);
	await shoot(staff, "232-staff-writers");

	await page.goto("/blog/drafts/new");
	const titleField = page.getByLabel("Title", { exact: true });
	await expect(titleField).toBeVisible(SLOW);
	const sendButton = page.getByRole("button", { name: "Send for review" });
	await expect(async () => {
		await titleField.fill("");
		await titleField.fill(title);
		await page
			.locator("#content")
			.fill("Two medics, one plan.\n\n## The plan\n\nHold the **left** side.");
		await expect(sendButton).toBeEnabled({ timeout: 1000 });
	}).toPass(SLOW);
	await shoot(page, "232-writer-editor");
	await send(page);
	await shoot(page, "232-writer-waiting");

	const read = async () => {
		await staff.goto("/admin/writers");
		const turnDown = staff.getByRole("button", {
			exact: true,
			name: "Turn down",
		});
		await clickUntil(
			staff.getByRole("button", { exact: true, name: "Read" }).first(),
			turnDown
		);
		return turnDown;
	};
	await expect(staff.getByText(name).first()).toBeVisible();
	const turnDown = await read();
	await expect(staff.getByRole("heading", { name: title })).toBeVisible();
	await shoot(staff, "232-staff-reads");
	await turnDown.click();
	await giveReason(staff, `Turn down "${title}"?`, REASON, "Turn down");
	await expect(staff.getByRole("heading", { name: title })).toHaveCount(
		0,
		SLOW
	);

	await page.reload();
	await expect(page.getByText(REASON).first()).toBeVisible(SLOW);
	await shoot(page, "232-writer-turned-down");
	await expect(sendButton).toBeEnabled();
	await send(page);

	await read();
	await staff.getByRole("button", { exact: true, name: "Publish" }).click();
	await dialogWith(staff, `Publish "${title}"?`)
		.getByRole("button", { exact: true, name: "Publish" })
		.click();
	await expect(staff.getByRole("heading", { name: title })).toHaveCount(
		0,
		SLOW
	);

	await page.goto("/blog/drafts");
	await expect(page.getByText("Published", { exact: true })).toBeVisible(SLOW);
	await shoot(page, "232-writer-list");
	await page.getByRole("link").filter({ hasText: title }).click();
	await page.getByText("Read it on the blog").click(SLOW);
	await expect(
		page.getByRole("heading", { level: 1, name: title })
	).toBeVisible(SLOW);
	await expect(page.getByText(name).first()).toBeVisible();
	await shoot(page, "232-on-the-blog");
	await admin.context.close();
	await writer.context.close();
});
