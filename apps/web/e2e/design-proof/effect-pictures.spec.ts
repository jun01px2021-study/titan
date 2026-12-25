// Every dropdown that picks an Unusual effect shows a picture of each effect
// left of its name, in the list and on the button (#2008): the Outpost's
// search and wanted item, the loadout page and the loadout builder, a robot's
// hat in the Mission Maker, and the lost trails and respawn effects of /plus.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { clickUntil } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { enter } from "./kit";

// The test site has neither TF2's item data nor its models: both come from
// the live site.
const LIVE = "https://titan.tf";
const TF2_DATA =
	/\/(?:assets\/tf|api\/tf2-data\/files|api\/tf2\/trading\/items)/u;
const STILL = 'img[src^="/art/unusual/"]';

/** A robot in the Team Captain, with Burning Flames on it. */
const POP = `WaveSchedule
{
	StartingCurrency 400
	Wave
	{
		WaveSpawn
		{
			Name "Flames"
			Where spawnbot
			TotalCount 1
			TFBot
			{
				Class HeavyWeapons
				Name "Burning Heavy"
				Item "Team Captain"
				ItemAttributes
				{
					ItemName "Team Captain"
					"attach particle effect" 13
				}
			}
		}
	}
}
`;

async function routeTf2(page: Page) {
	await page.route(TF2_DATA, async (route) => {
		const { pathname, search } = new URL(route.request().url());
		const live = await fetch(`${LIVE}${pathname}${search}`);
		await route.fulfill({
			body: Buffer.from(await live.arrayBuffer()),
			contentType: live.headers.get("content-type") ?? undefined,
			status: live.status,
		});
	});
}

/** The loadout page saves each pick for the game, which the test site cannot
 * check against TF2's items: the page is told that it was saved. */
async function routePresets(page: Page) {
	const worn = new Map<string, object>();
	await page.route(
		/\/api\/tf2\/creations\/loadouts\/active\/presets\/\d+/u,
		async (route) => {
			if (route.request().method() === "PUT") {
				const payload = route.request().postDataJSON() as { class: string };
				worn.set(payload.class, {
					class: payload.class,
					name: "Heavy",
					payload,
					slug: "effectPics",
				});
			}
			await route.fulfill({
				json: { enabled: true, loadouts: [...worn.values()] },
			});
		}
	);
}

const widthOf = (picture: Locator) =>
	picture.evaluate((img) => (img as HTMLImageElement).naturalWidth);

const drawn = (picture: Locator) =>
	expect.poll(() => widthOf(picture), SLOW).toBeGreaterThan(0);

/** The search box of the open list. */
const searchBox = (page: Page) => page.getByPlaceholder("Search effects");

/**
 * Opens the dropdown, which has a picture in each row in view and has not
 * asked for those far below, finds an effect by its name, picks it with the
 * keyboard and sees its picture on the button.
 */
async function pickEffect(
	page: Page,
	button: Locator,
	name: string,
	{ effect, size }: { effect: string; size: typeof DESKTOP }
) {
	const take = (step: string) =>
		shootPage(page, `2008-${name}-${step}`, [size], {
			suite: "design-proof",
		});
	await expect(button).toBeEnabled(SLOW);
	await button.scrollIntoViewIfNeeded();
	const search = searchBox(page);
	await clickUntil(button, search);
	const rows = page.getByRole("option");
	const loaded = () =>
		rows
			.locator(STILL)
			.evaluateAll(
				(all) =>
					all.filter((img) => (img as HTMLImageElement).naturalWidth > 0).length
			);
	// The list opens at the picked effect, so the rows in view can be any.
	await expect.poll(loaded, SLOW).toBeGreaterThan(3);
	expect(await loaded()).toBeLessThan((await rows.count()) / 2);
	await take("list");
	await search.fill(effect);
	await expect(rows.first()).toContainText(effect);
	await search.press("Enter");
	await expect(search).toBeHidden(SLOW);
	await expect(button).toContainText(effect);
	await drawn(button.locator(STILL));
	await take("picked");
}

const effectField = (inside: Locator | Page) =>
	inside.getByRole("button", { exact: true, name: "Unusual effect" }).first();

for (const [width, size] of [
	["desktop", DESKTOP],
	["phone", PHONE],
] as const) {
	test(`effects show their picture in every dropdown, ${width} (#2008)`, async ({
		browser,
	}) => {
		test.setTimeout(900_000);
		const { context, page } = await enter(browser, "user2");
		await page.setViewportSize(size);
		await routeTf2(page);
		await routePresets(page);
		const pick = (button: Locator, name: string, effect: string) =>
			pickEffect(page, button, name, { effect, size });

		await page.goto("/outpost?kind=tf2");
		await pick(effectField(page), "outpost-search", "Scorching Flames");

		await page.goto("/outpost/new?kind=tf2");
		const items = page.getByRole("dialog", { name: "What you want" });
		await clickUntil(
			page.getByRole("button", { name: "Add something you want" }).first(),
			items
		);
		await items.getByRole("searchbox").fill("Team Captain");
		await items
			.getByRole("button", { name: /Team Captain/ })
			.first()
			.click();
		const wanted = page
			.getByRole("dialog")
			.filter({ has: page.getByLabel("Quantity") });
		await expect(wanted).toBeVisible(SLOW);
		await pick(effectField(wanted), "wanted-item", "Sunbeams");

		await page.goto("/loadout");
		const slots = page.getByRole("region", {
			exact: true,
			name: "Weapons, hats and taunts",
		});
		await slots.getByRole("button", { exact: true, name: "Heavy" }).click();
		const taunts = page.getByRole("dialog", { name: "Heavy: Taunt" });
		await clickUntil(slots.getByRole("button", { name: /^Taunt 1: / }), taunts);
		await taunts.getByRole("searchbox").fill("Conga");
		await taunts.getByRole("button", { name: /Conga/ }).first().click();
		await pick(effectField(taunts), "loadout", "Showstopper");

		await page.goto("/loadout/builder?c=heavy&cosmetic1=378-u34");
		const hat = page.getByRole("button", { name: /^Cosmetic 1: .*Captain/ });
		await clickUntil(
			hat,
			page.getByRole("region", { name: "Cosmetic 1 items" })
		);
		await pick(effectField(page), "builder", "Burning Flames");

		await page.goto("/studio/missions");
		const paste = page.getByLabel("Paste a .pop file");
		await clickUntil(page.getByRole("button", { name: "Import .pop" }), paste);
		await paste.fill(POP);
		await page.getByRole("button", { name: "Open as a new draft" }).click();
		const settings = page.getByRole("dialog");
		await clickUntil(
			page.locator("[data-squad-card] button[aria-haspopup=dialog]").first(),
			settings
		);
		await settings.getByRole("tab", { name: /^Cosmetics/ }).click();
		await pick(effectField(settings), "mission-maker", "Green Confetti");

		await page.goto("/plus/plan");
		const lost = page.locator("#plus-try-lost-effect");
		await clickUntil(
			page.getByRole("button", { exact: true, name: "Lost trails" }),
			lost
		);
		await pick(lost, "plus-lost", "Abduction");
		const respawn = page.locator("#plus-try-respawn-effect");
		await clickUntil(
			page.getByRole("button", { exact: true, name: "Respawn effects" }),
			respawn
		);
		await pick(respawn, "plus-respawn", "Accursed");

		// An effect with no picture is its name alone, not a broken image.
		await page.route("**/art/unusual/3004.webp", (route) =>
			route.fulfill({ status: 404 })
		);
		await page.reload();
		await clickUntil(
			page.getByRole("button", { exact: true, name: "Respawn effects" }),
			respawn
		);
		await clickUntil(respawn, searchBox(page));
		const bare = page.getByRole("option", { name: "'72" });
		await bare.scrollIntoViewIfNeeded();
		await expect(bare.locator("img")).toHaveCount(0, SLOW);
		await context.close();
	});
}
