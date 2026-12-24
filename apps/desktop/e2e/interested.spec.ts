// "Interested" on a quiet server of Home's list (#1922) against the browser
// mock (mock-interested.ts): the count, pressing it, signed out, a failed
// press, and the row in a narrow window. LIVE_SHOTS saves screenshots for the
// issue.
import { expect, type Page, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const shots = process.env.LIVE_SHOTS;
const QUIET = "Titan SEA #5";

const shot = async (page: Page, name: string) => {
	if (shots) {
		await expect(page.locator("#splash")).toHaveCount(0);
		await page.waitForTimeout(400);
		await page.screenshot({ path: `${shots}/1922-launcher-${name}.png` });
	}
};

const servers = (page: Page) =>
	page.getByRole("region", { name: "Live servers" });
/** The visible one of the row's two places for it. */
const toggle = (page: Page) =>
	servers(page).getByRole("button", { name: /^Interested / });
const connect = (page: Page) =>
	servers(page).getByRole("button", { name: `Connect to ${QUIET}` });

const openHome = (page: Page, mocks: string[] = []) =>
	open(page, "home", ["no-auto-update", "quiet-favourite", ...mocks]);

for (const theme of ["light", "dark"] as const) {
	test(`press and press again, ${theme}`, async ({ page }) => {
		const problems = watch(page);
		await page.addInitScript(
			(value) => localStorage.setItem("theme", value),
			theme
		);
		await openHome(page, ["signed-in"]);
		// The quiet server alone has it, and Connect stays.
		await expect(toggle(page)).toHaveCount(1);
		await expect(toggle(page)).toHaveAccessibleName(`Interested 2/5: ${QUIET}`);
		await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
		await expect(connect(page)).toBeEnabled();
		await toggle(page).scrollIntoViewIfNeeded();
		await shot(page, `home-${theme}`);
		await toggle(page).click();
		await expect(toggle(page)).toHaveText("Interested 3/5");
		await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
		const notice = page.getByText(/^You get a notice at 5 players\./u);
		await expect(notice).toBeVisible();
		// In the launcher's own face, not the system font Sonner brings.
		await expect(notice).toHaveCSS("font-family", /^"?Hanken Grotesk/u);
		// Back from its pressed look, or axe reads the colours half way.
		await expect(toggle(page)).toHaveCSS("opacity", "1");
		expect(
			await seriousViolations(page, "section[aria-label='Live servers']")
		).toEqual([]);
		await shot(page, `pressed-${theme}`);
		await toggle(page).click();
		await expect(toggle(page)).toHaveText("Interested 2/5");
		await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
		expect(problems).toEqual([]);
	});
}

test("signed out: a press starts the sign-in", async ({ page }) => {
	await openHome(page, ["sign-in-waits"]);
	await toggle(page).click();
	await expect(
		page.getByText("Continue signing in in your browser")
	).toBeVisible();
	await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
});

test("a press that isn't saved says so and can be tried again", async ({
	page,
}) => {
	await openHome(page, ["signed-in", "interested-fails"]);
	await toggle(page).click();
	await expect(
		page.getByText("Couldn't connect. Check your internet and try again.")
	).toBeVisible();
	await expect(toggle(page)).toHaveText("Interested 2/5");
	await expect(toggle(page)).toBeEnabled();
});

test("offline there is no button to press", async ({ page }) => {
	await openHome(page, ["signed-in", "offline"]);
	await expect(connect(page)).toBeVisible();
	await expect(toggle(page)).toHaveCount(0);
});

test.describe("narrow window, 520 px", () => {
	test.use({ viewport: { height: 860, width: 520 } });

	test("the name, the button and Connect all fit", async ({ page }) => {
		await openHome(page, ["signed-in"]);
		await expect(toggle(page)).toHaveCount(1);
		const name = servers(page).getByText(QUIET, { exact: true });
		// Whole, not cut off with an ellipsis.
		expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
			true
		);
		const small = await toggle(page).boundingBox();
		const main = await connect(page).boundingBox();
		if (!(small && main)) {
			throw new Error("a button is not visible");
		}
		expect(small.x + small.width).toBeLessThanOrEqual(main.x);
		await shot(page, "narrow");
		await toggle(page).click();
		await expect(toggle(page)).toHaveText("Interested 3/5");
	});
});
