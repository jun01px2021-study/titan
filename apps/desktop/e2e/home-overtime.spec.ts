// Home's community goal card in Overtime (#1970) against the browser mock
// (mock-live.ts): the met goal stays, with the next stage under it.
import { expect, test } from "@playwright/test";

import { open, watch } from "./helpers";

test("a met goal stays on Home with its next Overtime stage", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "home", ["no-auto-update", "live-overtime"]);
	const card = page.getByRole("article", { name: "Community goal: Win Waves" });
	await expect(card.getByText("550 of 550")).toBeVisible();
	await expect(card.getByText("310 of 550")).toBeVisible();
	await expect(
		card.getByText(/^Stage 2 of 5 at 550 points: 1 Rare chest/u)
	).toBeVisible();
	expect(problems).toEqual([]);
});
