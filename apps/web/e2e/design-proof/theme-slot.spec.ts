// The "Profile theme" slot of the loadout with nothing in it, with a theme the
// player designed and with a shop theme (#2009). A design has no picture file,
// and its slot was an empty box.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { type Api, clickUntil } from "../flows/helpers";
import { SLOW, write } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { dialogWith, enter, shoot } from "./kit";

const DESIGNS = "/api/flair/designs";
/** A design as the Theme designer sends it. */
const OWN = {
	look: {
		day: {
			button: "#1d6a4a",
			card: "#e4f1ea",
			page: "#f4faf7",
			text: "#10241b",
		},
		motion: "none",
		night: {
			button: "#7cc7ff",
			card: "#1d2530",
			page: "#10161e",
			text: "#ecf2f8",
		},
		pieces: {},
		scene: { id: "autumn", kind: "drawn" },
	},
	name: "E2E slot",
};
const EMPTY = "Profile theme (empty)";
const CUSTOM = `Profile theme: Custom theme, ${OWN.name}`;
const ITEM = "Final Delivery";

/** One copy of a shop theme, also where the ensure job did not run yet. */
const GIVE_THEME = `
	const { siteItemLegacyId } = await import("@hype/contracts/site-items");
	const { ensureReleasedItems } = await import(
		"./src/services/inventory/released-items"
	);
	const { siteItemDefs } = await import(
		"./src/services/inventory/site-items"
	);
	const { grantItems } = await import("./src/services/inventory/items");
	const legacyId = siteItemLegacyId({ id: "theme-badlands", source: "flair" });
	await ensureReleasedItems(
		siteItemDefs().filter((def) => def.legacyId === legacyId)
	);
	const item = await db.StoreItemModel.findOne({ legacyId }).lean();
	await grantItems(
		{ steamId: user.steamId, userId: String(user._id) },
		String(item._id),
		1,
		undefined,
		{ cause: { origin: "unknown" } }
	);
`;

/** A run that failed may have left its own. */
async function removeOwn(api: Api): Promise<void> {
	const { body } = await api.get<{ designs: { id: string; name: string }[] }>(
		DESIGNS
	);
	for (const { id, name } of body.designs) {
		if (name === OWN.name) {
			await api.send("DELETE", `${DESIGNS}/${id}`);
		}
	}
}

const slotOf = (page: Page, name: string): Locator =>
	page.getByRole("button", { exact: true, name });

/** Presses a choice of the open picker and waits until it is saved. */
async function choose(page: Page, name: string, path: string): Promise<void> {
	const picker = dialogWith(page, "Select item to wear");
	const saved = page.waitForResponse(
		(r) => r.url().endsWith(path) && r.request().method() !== "GET"
	);
	await picker.getByRole("button", { exact: true, name }).click();
	expect((await saved).status()).toBe(200);
	await expect(picker).toBeHidden();
}

/** The picture of a design fills its slot: the empty box was 0 px wide. */
async function expectPicture(slot: Locator): Promise<void> {
	await expect(slot).toBeVisible(SLOW);
	const picture = await slot.locator(".theme-thumb--own").boundingBox();
	expect(picture?.width ?? 0).toBeGreaterThan(40);
	expect(picture?.height ?? 0).toBeGreaterThan(40);
}

test("the profile theme slot is never blank (#2009)", async ({ browser }) => {
	test.setTimeout(240_000);
	const { api, context, page } = await enter(browser, "mod");
	await removeOwn(api);
	inDatabase("give a profile theme", GIVE_THEME, { KEY: ROLE_USERS.mod });
	await write(api, "PUT", "/api/flair/equip", { itemId: null, kind: "theme" });

	// Nothing worn: the plus sign.
	await page.goto("/loadout/website");
	const empty = slotOf(page, EMPTY);
	await expect(empty.locator("svg")).toBeVisible(SLOW);
	await shoot(page, "2009-none", empty);

	// The player's own theme: its picture and its name.
	const { id } = await write<{ id: string }>(api, "POST", DESIGNS, OWN);
	await write(api, "POST", `${DESIGNS}/${id}/save`, OWN);
	await write(api, "POST", `${DESIGNS}/${id}/wear`, { places: ["profile"] });
	await page.reload();
	const custom = slotOf(page, CUSTOM);
	await expectPicture(custom);
	await shoot(page, "2009-custom", custom);
	await page.goto("/inventory/me?category=Site+Look");
	await expectPicture(custom);
	await shoot(page, "2009-custom-inventory", custom);

	// A press offers to edit it, to change it and to take it off.
	await page.goto("/loadout/website");
	const picker = dialogWith(page, "Select item to wear");
	await clickUntil(custom, picker);
	const own = picker.getByRole("button", { exact: true, name: OWN.name });
	await expect(own).toHaveAttribute("aria-pressed", "true");
	await expect(picker.locator('a[href="/theme"]')).toHaveText(
		"Edit in the theme designer"
	);
	await expect(
		picker.getByRole("button", { exact: true, name: "Empty slot" })
	).toBeVisible();
	await shoot(page, "2009-choices", own);

	// A shop theme, and back to the player's own from the same list.
	await choose(page, ITEM, "/api/flair/equip");
	const item = slotOf(page, `Profile theme: ${ITEM}`);
	await expect(item.locator(".theme-thumb")).toBeVisible(SLOW);
	await shoot(page, "2009-item", item);
	await clickUntil(item, picker);
	await choose(page, OWN.name, `/${id}/wear`);
	await expectPicture(custom);

	// Taken off: the plus sign again.
	await clickUntil(custom, picker);
	await choose(page, "Empty slot", "/api/flair/equip");
	await expect(empty.locator("svg")).toBeVisible(SLOW);
	await removeOwn(api);
	await context.close();
});
