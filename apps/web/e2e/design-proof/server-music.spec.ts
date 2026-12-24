// Server Music (#218): one switch for all music Titan plays in the game, kept
// after a reload.
import { expect, test } from "@playwright/test";

import { SLOW } from "../social-proof/kit";
import { enter, shoot } from "./kit";

test("a player turns the server music off", async ({ browser }) => {
	test.setTimeout(120_000);
	const { context, page } = await enter(browser, "user");
	const music = page.getByRole("switch", { exact: true, name: "Server Music" });
	const settled = () => page.waitForLoadState("networkidle");
	await page.goto("/settings/game");
	await expect(music).toBeChecked(SLOW);
	await settled();
	await music.click();
	await expect(music).not.toBeChecked();
	await settled();
	await page.reload();
	await expect(music).not.toBeChecked(SLOW);
	await shoot(page, "218-server-music", music);
	await settled();
	await music.click();
	await expect(music).toBeChecked();
	await settled();
	await context.close();
});
