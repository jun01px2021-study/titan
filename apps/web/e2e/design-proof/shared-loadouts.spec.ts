// TF2 loadouts from the Loadout page (#2031), by desktop and by phone: a
// player saves what the Soldier wears, shares it, and changes it without
// changing the link; a visitor opens the link signed out; another player
// finds it in Browse, wears it and takes it off again. The addresses of the
// Builder, which was here before, still open what they did.
import {
	type Browser,
	expect,
	type Locator,
	type Page,
	test,
} from "@playwright/test";

import { BASE_URL } from "../env";
import { type Api, clickUntil, runId } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { dialogWith, enter } from "./kit";

// The test site has neither TF2's item data nor its models: both come from
// the live site.
const LIVE = "https://titan.tf";
const TF2_DATA = /\/(?:assets\/tf|api\/tf2-data\/files)/u;
const LOADOUTS = "/api/tf2/creations/loadouts";

// One after the other: they dress the same demo players.
test.describe.configure({ mode: "default" });

const ROCKET_LAUNCHER = { defindex: 205, slot: "primary" };
const TEAM_CAPTAIN = { defindex: 378, slot: "cosmetic" };

interface Payload {
	class: string;
	items: { defindex: number; slot: string }[];
}

interface Row {
	name: string;
	payload: Payload;
	slug: string;
	visibility: string;
}

async function routeTf2(page: Page): Promise<void> {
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

/** The preset the player uses in game, on the API. */
async function presetPath(api: Api): Promise<string> {
	const { body } = await api.get<{ activePreset: number }>(
		"/api/inventory/loadout"
	);
	return `${LOADOUTS}/active/presets/${body.activePreset}`;
}

const itemsOf = (rows: readonly { payload: Payload }[]): number[] =>
	rows
		.filter(({ payload }) => payload.class === "soldier")
		.flatMap(({ payload }) => payload.items.map(({ defindex }) => defindex));

/** The items the Soldier wears, as the server has them. */
async function soldierWears(api: Api, preset: string): Promise<number[]> {
	const { body } = await api.get<{ loadouts: { payload: Payload }[] }>(preset);
	return itemsOf(body.loadouts);
}

async function dress(
	api: Api,
	preset: string,
	items: Payload["items"]
): Promise<void> {
	const { status } = await api.send("PUT", preset, {
		class: "soldier",
		held: "primary",
		items,
		schemaVersion: 1,
	});
	expect(status).toBe(200);
}

/** The TF2 part of the loadout page, on the Soldier. */
async function openSoldier(page: Page): Promise<Locator> {
	await page.goto("/loadout");
	const part = page.getByRole("region", {
		exact: true,
		name: "Weapons, hats and taunts",
	});
	const soldier = part.getByRole("button", { name: /^Soldier/u }).first();
	await expect(async () => {
		await soldier.click();
		await expect(soldier).toHaveAttribute("aria-pressed", "true", {
			timeout: 2000,
		});
	}).toPass(SLOW);
	const save = part.getByRole("button", { exact: true, name: "Save" });
	await expect(save).toBeVisible(SLOW);
	await save.evaluate((button) => button.scrollIntoView({ block: "center" }));
	return part;
}

/** Somebody with the link and no account. */
async function visitor(browser: Browser, size: typeof DESKTOP) {
	const context = await browser.newContext({
		baseURL: BASE_URL,
		viewport: size,
	});
	const page = await context.newPage();
	await routeTf2(page);
	return { context, page };
}

for (const [width, size] of [
	["desktop", DESKTOP],
	["phone", PHONE],
] as const) {
	test(`save, share, wear and find a loadout, ${width} (#2031)`, async ({
		browser,
	}) => {
		test.setTimeout(600_000);
		const name = `Rocket ${width} ${runId()}`;
		const take = (page: Page, what: string, at?: Locator) =>
			shootPage(page, `2031-${what}`, [size], { at, suite: "design-proof" });
		const button = (where: Locator | Page, label: string) =>
			where.getByRole("button", { exact: true, name: label });

		// The maker's Soldier has picks that are in no list yet.
		const maker = await enter(browser, "user2");
		await maker.context.grantPermissions(["clipboard-read", "clipboard-write"]);
		await maker.page.setViewportSize(size);
		await routeTf2(maker.page);
		const makerPreset = await presetPath(maker.api);
		await dress(maker.api, makerPreset, [ROCKET_LAUNCHER, TEAM_CAPTAIN]);
		const part = await openSoldier(maker.page);
		await expect(part.getByText("Not in My loadouts yet.")).toBeVisible(SLOW);
		await take(maker.page, "picks", button(part, "Save"));

		// Save: only its maker can open it.
		const saving = dialogWith(maker.page, "Save this Soldier loadout");
		await clickUntil(button(part, "Save"), saving);
		await saving.getByLabel("Name").fill(name);
		await take(maker.page, "save");
		await button(saving, "Save").click();
		await expect(part.getByText(`${name}, only you can open it.`)).toBeVisible(
			SLOW
		);
		const mine = await maker.api.get<{ items: Row[] }>(`${LOADOUTS}/mine`);
		const made = mine.body.items.find((row) => row.name === name);
		expect(made?.visibility).toBe("private");
		const slug = made?.slug ?? "";
		const guest = await visitor(browser, size);
		const asGuest = () => guest.page.request.get(`${LOADOUTS}/${slug}`);
		expect((await asGuest()).status()).toBe(404);

		// Share asks once, and nothing is open before the yes.
		const asking = dialogWith(maker.page, "Only you can open it now.");
		await button(part, "Share").click();
		await expect(asking).toBeVisible(SLOW);
		await take(maker.page, "share");
		expect((await asGuest()).status()).toBe(404);
		await button(asking, "Share").click();
		await expect(maker.page.getByText("Link copied").first()).toBeVisible(SLOW);
		const link = await maker.page.evaluate(() =>
			navigator.clipboard.readText()
		);
		expect(new URL(link).pathname).toBe(`/loadout/shared/${slug}`);
		await expect(
			part.getByText(`${name}, anyone with the link can open it.`)
		).toBeVisible(SLOW);

		// The link, signed out.
		await guest.page.goto(new URL(link).pathname);
		await expect(guest.page.getByRole("heading", { name }).first()).toBeVisible(
			SLOW
		);
		await expect(
			guest.page.getByRole("button", { name: /Team Captain/u }).first()
		).toBeVisible(SLOW);
		await expect(guest.page.getByText("Sign in to wear")).toBeVisible(SLOW);
		await expect(guest.page.getByText("Getting dressed")).toHaveCount(0, {
			timeout: 120_000,
		});
		await take(guest.page, "link-signed-out");

		// Another pick changes what he wears, not the link, until Save changes.
		const shared = async () =>
			itemsOf([(await (await asGuest()).json()) as Row]);
		await dress(maker.api, makerPreset, [ROCKET_LAUNCHER]);
		expect(await shared()).toEqual([205, 378]);
		await openSoldier(maker.page);
		await expect(
			part.getByText(`${name}, changed since you saved it.`)
		).toBeVisible(SLOW);
		await take(maker.page, "changed", button(part, "Save"));
		await clickUntil(button(part, "Save"), saving);
		await button(saving, "Save changes").click();
		await expect(saving).toBeHidden(SLOW);
		await expect.poll(shared, SLOW).toEqual([205]);

		// My loadouts, where he can wear it again.
		const sheet = maker.page.getByRole("dialog").filter({
			hasText: "Soldier loadouts",
		});
		await clickUntil(button(part, "My loadouts"), sheet);
		await expect(button(sheet, `Wearing ${name}`)).toBeVisible(SLOW);
		await take(maker.page, "my-loadouts");
		const opened = await maker.api.send("PATCH", `${LOADOUTS}/${slug}`, {
			visibility: "public",
		});
		expect(opened.status).toBe(200);

		// Browse: another player wears it, and Undo gives back their own.
		const other = await enter(browser, "user");
		await other.page.setViewportSize(size);
		await routeTf2(other.page);
		const otherPreset = await presetPath(other.api);
		await dress(other.api, otherPreset, [TEAM_CAPTAIN]);
		const theirs = await openSoldier(other.page);
		const wall = other.page.getByRole("dialog").filter({
			hasText: "Soldier loadouts",
		});
		await clickUntil(button(theirs, "Browse"), wall);
		await expect(button(wall, `Wear ${name}`)).toBeVisible(SLOW);
		await take(other.page, "browse");
		const theyWear = () => soldierWears(other.api, otherPreset);
		await button(wall, `Wear ${name}`).click();
		await expect.poll(theyWear, SLOW).toEqual([205]);
		await button(other.page, "Undo").click();
		await expect.poll(theyWear, SLOW).toEqual([378]);
		await button(wall, `Wear ${name}`).click();
		await expect(button(wall, `Wearing ${name}`)).toBeVisible(SLOW);
		await expect.poll(theyWear, SLOW).toEqual([205]);
		await take(other.page, "wearing");

		// Wearing it changed nothing for its maker.
		expect(await shared()).toEqual([205]);
		expect(await soldierWears(maker.api, makerPreset)).toEqual([205]);
		await maker.api.send("DELETE", `${LOADOUTS}/${slug}`);
		await guest.context.close();
		await maker.context.close();
		await other.context.close();
	});
}

for (const [width, size] of [
	["desktop", DESKTOP],
	["phone", PHONE],
] as const) {
	test(`the Builder's old addresses still open, ${width} (#2031)`, async ({
		browser,
	}) => {
		test.setTimeout(600_000);
		const name = `Old link ${width} ${runId()}`;
		const maker = await enter(browser, "user2");
		const { body, status } = await maker.api.send<Row>("POST", LOADOUTS, {
			name,
			payload: {
				class: "soldier",
				held: "primary",
				items: [ROCKET_LAUNCHER, TEAM_CAPTAIN],
				schemaVersion: 1,
			},
			visibility: "unlisted",
		});
		expect(status).toBe(201);
		const { slug } = body;

		// All of it signed out.
		const { context, page } = await visitor(browser, size);
		await context.grantPermissions(["clipboard-read", "clipboard-write"]);
		const take = (what: string) =>
			shootPage(page, `2031-${what}`, [size], { suite: "design-proof" });
		// The page writes the class it shows into its own address, at a moment
		// of its own: that one part may be there or not.
		const at = (to: string) => {
			const { pathname, searchParams } = new URL(page.url());
			if (!to.includes("c=") && searchParams.get("c") === "soldier") {
				searchParams.delete("c");
			}
			const query = searchParams.toString();
			return query ? `${pathname}?${query}` : pathname;
		};
		for (const [from, to] of [
			["/loadout/builder", "/loadout"],
			["/loadout/builder/mine", "/loadout?loadouts=mine"],
			["/loadout/builder/browse", "/loadout?loadouts=browse"],
			[`/loadout/builder?l=${slug}`, `/loadout/shared/${slug}`],
			[
				"/loadout/builder?c=soldier&primary=205&cosmetic1=378",
				"/loadout/shared?c=soldier&primary=205&cosmetic1=378",
			],
		] as const) {
			await page.goto(from);
			await expect.poll(() => at(to), SLOW).toBe(to);
		}
		await expect(
			page.getByRole("button", { name: /Team Captain/u }).first()
		).toBeVisible(SLOW);
		await page.goto(`/loadout/builder?l=${slug}`);
		await expect(page.getByRole("heading", { name }).first()).toBeVisible(SLOW);

		await page.goto("/loadout/builder/browse");
		await expect(
			page.getByRole("dialog").filter({ hasText: "loadouts" })
		).toBeVisible(SLOW);
		await take("old-browse");
		await page.goto("/loadout/builder/mine");
		await expect(page.getByText("Your loadouts").first()).toBeVisible(SLOW);
		await take("old-mine");

		// Two parts, no Builder. Trying on and sharing need no account.
		await page.goto("/loadout?c=soldier");
		const parts = page.getByRole("navigation", {
			exact: true,
			name: "Loadout",
		});
		await expect(parts.getByRole("link")).toHaveText(["Game", "Website"]);
		const weapons = page.getByRole("region", { name: "Primary items" });
		await weapons.getByPlaceholder("Search by name").fill("Black Box");
		await weapons
			.getByRole("button", { name: /^(?:The )?Black Box$/u })
			.click();
		await expect(
			weapons.getByRole("button", { name: /Black Box/u, pressed: true })
		).toBeVisible(SLOW);
		await page.getByRole("button", { exact: true, name: "Copy link" }).click();
		await expect(page.getByText("Link copied").first()).toBeVisible(SLOW);
		const link = await page.evaluate(() => navigator.clipboard.readText());
		await expect(page.getByText("Getting dressed")).toHaveCount(0, {
			timeout: 120_000,
		});
		await take("signed-out");
		const friend = await visitor(browser, size);
		const { pathname, search } = new URL(link);
		expect(pathname).toBe("/loadout/shared");
		await friend.page.goto(`${pathname}${search}`);
		await expect(
			friend.page.getByRole("button", { name: /Black Box/u }).first()
		).toBeVisible(SLOW);

		await maker.api.send("DELETE", `${LOADOUTS}/${slug}`);
		await friend.context.close();
		await context.close();
		await maker.context.close();
	});
}
