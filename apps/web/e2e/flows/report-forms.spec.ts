// The two report forms, sent through the page as a player does: what was typed
// is saved, the player lands on their report, and staff can read it.
import { expect, type Page, test } from "@playwright/test";

import { openSession, runId } from "./helpers";

/** Sends the open form to `path` and gives the number of what it made. */
async function submit(page: Page, path: string): Promise<string> {
	const sent = page.waitForResponse(
		(r) => r.url().endsWith(path) && r.request().method() === "POST"
	);
	await page.getByRole("button", { name: "Submit report" }).click();
	expect((await sent).status()).toBe(201);
	await page.waitForURL(/\/tickets\/\d+$/);
	return page.url().split("/").pop() ?? "";
}

test("report forms: a bug report is saved and staff can read it", async ({
	browser,
}) => {
	const user = await openSession(browser, "user");
	const text = `E2E bug report ${runId()}`;
	await user.page.goto("/support/report/bug");
	await user.page.getByLabel("Evidence").fill("https://example.com/proof");
	await user.page.getByLabel("Description").fill(text);
	const number = await submit(user.page, "/api/support/reports/bug");
	await expect(user.page.getByText(text).first()).toBeVisible();

	const staff = await openSession(browser, "admin");
	await staff.page.goto(`/admin/bug-reports/${number}`);
	await expect(staff.page.getByText(text).first()).toBeVisible();
	await Promise.all([user.context.close(), staff.context.close()]);
});

test("report forms: a player report is saved and staff can read it", async ({
	browser,
}) => {
	const user = await openSession(browser, "user");
	const text = `E2E player report ${runId()}`;
	await user.page.goto("/support/report/player");
	await user.page.getByLabel("Name", { exact: true }).fill("Test Offender");
	await user.page.getByLabel(/^Status output/).fill("[U:1:22202]");
	await user.page.getByLabel("Evidence").fill("https://example.com/proof");
	await user.page.getByLabel("Description").fill(text);
	const number = await submit(user.page, "/api/support/reports/player");
	await expect(user.page.getByText(text).first()).toBeVisible();

	const staff = await openSession(browser, "admin");
	await staff.page.goto(`/admin/reports/${number}`);
	await expect(staff.page.getByText(text).first()).toBeVisible();
	await Promise.all([user.context.close(), staff.context.close()]);
});
