// What the walks of new features share: a signed-in player on a wide screen,
// pictures light and dark at both widths, and the question before a purchase.
import type { Browser, Locator, Page } from "@playwright/test";

import type { SessionRole } from "../env";
import { clearRewards, openSession, type Session } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { onlyLocal } from "../social-proof/kit";

export const shoot = (page: Page, name: string, at?: Locator) =>
	shootPage(page, name, [PHONE, DESKTOP], { at, suite: "design-proof" });

/** A demo player on this browser. Never on the real site. */
export async function enter(
	browser: Browser,
	role: SessionRole
): Promise<Session> {
	onlyLocal();
	const session = await openSession(browser, role);
	await session.page.setViewportSize(DESKTOP);
	// "You earned a reward!" would cover the page.
	await clearRewards(session.api);
	return session;
}

/** The dialog that has this text, whichever kind it is. */
export const dialogWith = (page: Page, text: RegExp | string) =>
	page
		.getByRole("alertdialog")
		.or(page.getByRole("dialog"))
		.filter({ hasText: text });

/** Gives a staff action its reason and presses its button. */
export async function giveReason(
	page: Page,
	title: RegExp | string,
	reason: string,
	button: string
): Promise<void> {
	const question = dialogWith(page, title);
	await question.getByLabel("Reason").fill(reason);
	await question.getByRole("button", { exact: true, name: button }).click();
}
