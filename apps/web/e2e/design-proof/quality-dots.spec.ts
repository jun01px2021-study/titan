// A dropdown that picks a TF2 quality or a rarity shows a dot in its colour
// before each name, in the list and on the button; "Any quality" and "All
// rarities" have a soft grey dot (#2008). No dot has an edge. One of each: the
// Outpost's search and the auctions.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { clickUntil } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { enter } from "./kit";

const DOT = "[data-slot=option-dot]";
/** A dot has its own colour; the grey dot of "any" has the theme's. */
const COLOURED = /background-color/u;
const NOTHING = "rgba(0, 0, 0, 0)";

/** A filled dot without an edge. */
async function expectPlain(dot: Locator) {
	await expect(dot).toHaveCSS("border-top-width", "0px");
	await expect(dot).not.toHaveCSS("background-color", NOTHING);
}

/** Picks an option of the dropdown and sees its dot; the first is "any". */
async function pickWithDot(
	page: Page,
	button: Locator,
	name: string,
	{ any, pick, size }: { any: string; pick: string; size: typeof DESKTOP }
) {
	const take = (step: string) =>
		shootPage(page, `2008-${name}-${step}`, [size], {
			suite: "design-proof",
		});
	const rows = page.getByRole("option");
	const row = (label: string) =>
		page.getByRole("option", { exact: true, name: label });
	await expect(button).toBeEnabled(SLOW);
	await button.scrollIntoViewIfNeeded();
	await clickUntil(button, row(any));
	await expect(rows.locator(DOT)).toHaveCount(await rows.count());
	await expect(row(any).locator(DOT)).not.toHaveAttribute("style", COLOURED);
	await expect(row(pick).locator(DOT)).toHaveAttribute("style", COLOURED);
	await expectPlain(row(any).locator(DOT));
	await expectPlain(row(pick).locator(DOT));
	await take("list");

	await row(pick).click();
	await expect(rows).toHaveCount(0, SLOW);
	await expect(button).toContainText(pick);
	await expect(button.locator(DOT)).toHaveAttribute("style", COLOURED);
	await take("picked");

	// The site remembers the choice for the player: leave none behind.
	await clickUntil(button, row(any));
	await row(any).click();
	await expect(button).toContainText(any);
	await expect(button.locator(DOT)).not.toHaveAttribute("style", COLOURED);
}

for (const [width, size] of [
	["desktop", DESKTOP],
	["phone", PHONE],
] as const) {
	test(`qualities and rarities show their colour, ${width} (#2008 dots)`, async ({
		browser,
	}) => {
		test.setTimeout(240_000);
		const { context, page } = await enter(browser, "user2");
		await page.setViewportSize(size);

		await page.goto("/outpost?kind=tf2");
		await pickWithDot(
			page,
			page.getByRole("combobox", { exact: true, name: "Quality" }),
			"quality",
			{ any: "Any quality", pick: "Strange", size }
		);

		await page.goto("/market/auctions");
		const rarity = page.getByRole("combobox", { exact: true, name: "Rarity" });
		if (width === "phone") {
			await clickUntil(
				page.getByRole("button", { name: /^Sort and filters/ }),
				rarity
			);
		}
		await pickWithDot(page, rarity, "rarity", {
			any: "All rarities",
			pick: "Epic",
			size,
		});
		await context.close();
	});
}
