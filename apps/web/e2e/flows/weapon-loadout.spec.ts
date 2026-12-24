// Weapons kept from MvM on the site, at desktop 1440 and phone 390: the
// inventory shows how worn one is (#1599), and the loadout gives one to a
// class slot, with the same wear, still there after a reload (#1349). On a
// hand-started (workflow_dispatch) run it also attaches shots, as close proof,
// with those of the player in 3D next to the slots (#1642). An Acrylic Sword
// goes in the Demoman's melee slot the same way (#1650).
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import {
	expect,
	type Locator,
	type Page,
	type TestInfo,
	test,
} from "@playwright/test";

import { ROLE_USERS, WEB_DIR } from "../env";
import { forceTheme } from "../fixtures";
import { clearRewards, openSession } from "./helpers";

const SHOTS =
	process.env.GITHUB_EVENT_NAME === "workflow_dispatch" ||
	process.env.E2E_PROOF_SHOTS === "1";

const VIEWS = [
	{ size: { height: 900, width: 1440 }, theme: "light" },
	{ size: { height: 900, width: 1440 }, theme: "dark" },
	{ size: { height: 844, width: 390 }, theme: "light" },
	{ size: { height: 844, width: 390 }, theme: "dark" },
] as const;

const MINIGUN = "Giant Heavy's Minigun";
const WEAR = "Well-Worn, 318 of 900";
/** Heavy (6), primary (0), preset A. */
const HEAVY_PRIMARY = "/api/inventory/loadout/0/weapons/6/0";

/** The part of the loadout page with the TF2 slots of a class. */
const itemsPart = (page: Page): Locator =>
	page.getByRole("region", { exact: true, name: "Weapons, hats and taunt" });

/** The kept weapons in the picker of a primary slot, which is open. */
async function keptPrimaries(
	page: Page,
	press: (target: Locator) => Promise<void>
): Promise<Locator> {
	const picker = page.getByRole("dialog").filter({ hasText: ": Primary" });
	await press(picker.getByRole("tab", { name: /^Kept from MvM/ }));
	return picker.getByRole("group", { name: "Kept primary weapons" });
}

/** Closes the picker of a slot. */
async function closePicker(
	page: Page,
	press: (target: Locator) => Promise<void>
) {
	const picker = page.getByRole("dialog");
	await press(picker.getByRole("button", { exact: true, name: "Done" }));
	await expect(picker).toBeHidden();
}

/** Gives a demo user two worn weapons (src/scripts/test-weapon.ts). */
function giveWeapons(user: string): void {
	execFileSync("bun", ["src/scripts/test-weapon.ts", "--user", user], {
		cwd: join(WEB_DIR, "..", "server"),
		encoding: "utf8",
		env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
	});
}

async function look(page: Page, info: TestInfo, what: string) {
	if (!SHOTS) {
		return;
	}
	await page
		.waitForLoadState("networkidle", { timeout: 5000 })
		.catch(() => undefined);
	await info.attach(`${what}.png`, {
		body: await page.screenshot(),
		contentType: "image/png",
	});
}

test("a kept weapon shows its wear and goes in a class slot (#1349, #1599)", async ({
	browser,
}, info) => {
	test.setTimeout(240_000);
	giveWeapons(ROLE_USERS.user);
	for (const { size, theme } of VIEWS) {
		const at = `${size.width}-${theme}`;
		const touch = size.width < 768;
		const { api, context, page } = await openSession(browser, "user", {
			touch,
		});
		const press = (target: Locator) => (touch ? target.tap() : target.click());
		await page.setViewportSize(size);
		await forceTheme(page, theme);
		await clearRewards(api);

		// The inventory: a bar on the tile, the words in the inspect window.
		await page.goto("/inventory/me?q=Giant+Heavy");
		const tile = page.locator("main button", {
			has: page.getByRole("img", { name: MINIGUN }),
		});
		await expect(tile.first().getByRole("meter")).toBeVisible();
		await look(page, info, `1599-inventory-${at}`);
		await press(tile.first());
		const inspect = page.getByRole("dialog").filter({ hasText: MINIGUN });
		await expect(inspect.getByText(WEAR)).toBeVisible();
		await look(page, info, `1599-inspect-${at}`);

		// The loadout: the slot takes the weapon at once and keeps it.
		await page.goto("/loadout");
		// The page opens on the first class with a kept weapon, and the player can
		// have one of another class too.
		const heavy = itemsPart(page).getByRole("button", {
			exact: true,
			name: "Heavy",
		});
		const slot = itemsPart(page).getByRole("button", { name: /^Primary: / });
		await press(heavy);
		await slot.scrollIntoViewIfNeeded();
		await press(slot);
		const picker = await keptPrimaries(page, press);
		await expect(picker.getByText(WEAR)).toBeVisible();
		await look(page, info, `1349-picker-${at}`);
		const saved = page.waitForResponse(
			(r) => r.url().endsWith(HEAVY_PRIMARY) && r.request().method() === "PUT"
		);
		await press(picker.getByText(MINIGUN).first());
		expect((await saved).status()).toBe(200);
		await page.reload();
		await press(heavy);
		await slot.scrollIntoViewIfNeeded();
		await expect(slot).toHaveAccessibleName(
			`Primary: Epic ${MINIGUN}, ${WEAR}, in hand`
		);
		await look(page, info, `1349-loadout-${at}`);

		const cleared = await api.send("PUT", HEAVY_PRIMARY, { inventoryId: null });
		expect(cleared.status).toBe(200);
		await context.close();
	}
});

const SWORD = "Acrylic Sword (Lvl 5)";
/** Demoman (4), melee (2), preset A. */
const DEMOMAN_MELEE = "/api/inventory/loadout/0/weapons/4/2";

test("an Acrylic Sword goes in the Demoman's melee slot (#1650)", async ({
	browser,
}, info) => {
	test.setTimeout(240_000);
	giveWeapons(ROLE_USERS.user2);
	for (const { size, theme } of VIEWS) {
		const at = `${size.width}-${theme}`;
		const touch = size.width < 768;
		const { api, context, page } = await openSession(browser, "user2", {
			touch,
		});
		const press = (target: Locator) => (touch ? target.tap() : target.click());
		await page.setViewportSize(size);
		await forceTheme(page, theme);
		await routeModels(page);
		await clearRewards(api);
		await page.goto("/loadout");
		const weapons = itemsPart(page);
		const demoman = weapons.getByRole("button", {
			exact: true,
			name: "Demoman",
		});
		const slot = weapons.getByRole("button", { name: /^Melee: / });
		await press(demoman);
		await slot.scrollIntoViewIfNeeded();
		await press(slot);
		const picker = page.getByRole("dialog").filter({ hasText: ": Melee" });
		await press(picker.getByRole("tab", { name: /^Kept from MvM/ }));
		const kept = picker.getByRole("group", { name: "Kept melee weapons" });
		await expect(kept.getByText(SWORD).first()).toBeVisible();
		await look(page, info, `1650-picker-${at}`);
		const saved = page.waitForResponse(
			(r) => r.url().endsWith(DEMOMAN_MELEE) && r.request().method() === "PUT"
		);
		await press(kept.getByText(SWORD).first());
		expect((await saved).status()).toBe(200);

		// Still there after a reload.
		await page.reload();
		await press(demoman);
		await expect(slot).toHaveAccessibleName(
			/^Melee: Mythic Acrylic Sword \(Lvl 5\)/
		);
		await weapons.evaluate((card) => card.scrollIntoView());
		await page.evaluate(() => window.scrollBy(0, -80));
		await look(page, info, `1650-loadout-${at}`);

		const cleared = await api.send("PUT", DEMOMAN_MELEE, { inventoryId: null });
		expect(cleared.status).toBe(200);
		await context.close();
	}
});

// A click on a slot opens its picker, and the preview card of the item in the
// slot stays out of the way: it used to open on top of the picker (#1806).
test("the preview card of a slot does not open over its picker (#1806)", async ({
	browser,
}) => {
	const { api, context, page } = await openSession(browser, "user2");
	await page.setViewportSize({ height: 900, width: 1440 });
	await clearRewards(api);
	await page.goto("/loadout");
	const slot = page
		.getByRole("button", { name: /^Bubble \d: / })
		.filter({ has: page.locator("[data-item-hover]") })
		.first();
	const card = page.locator("#item-preview-card");
	const picker = page
		.getByRole("dialog")
		.filter({ hasText: "Select item to equip" });
	// The card opens after 250 ms: a second without it means it stays away.
	const soon = { state: "visible", timeout: 1000 } as const;

	// A card that is open closes on the click.
	await expect(async () => {
		await page.mouse.move(0, 0);
		await slot.hover();
		await expect(card).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: 30_000 });
	await slot.click();
	await expect(picker).toBeVisible();
	await expect(card).toBeHidden();
	await expect(card.waitFor(soon)).rejects.toThrow();

	// Pressed at once, the card that was about to open does not open.
	await picker.getByRole("button", { name: "Close" }).first().click();
	await expect(picker).toBeHidden();
	await page.mouse.move(0, 0);
	await expect(card).toBeHidden();
	await slot.click();
	await expect(picker).toBeVisible();
	await expect(card.waitFor(soon)).rejects.toThrow();
	await context.close();
});

// The player in 3D (#1642). The test site has neither TF2's models nor a Steam
// backpack: the models come from the live site, what the player has equipped
// in TF2 from here.
const LIVE = "https://titan.tf";
const MODELS = /\/(?:assets\/tf|api\/tf2-data\/files)\//u;
const item = (
	defindex: number,
	name: string,
	position: string,
	icon: string
) => ({
	defindex,
	icon: `backpack/${icon}`,
	name,
	position,
	quality: 6,
	slot: position === "head" ? "cosmetic" : position,
});
const C_MODELS = "workshop/weapons/c_models";
const EQUIPPED = {
	classes: {
		demoman: [],
		engineer: [
			item(
				155,
				"The Southern Hospitality",
				"melee",
				`${C_MODELS}/c_spikewrench/c_spikewrench`
			),
		],
		heavy: [
			item(
				41,
				"Natascha",
				"primary",
				"weapons/c_models/c_w_ludmila/c_w_ludmila"
			),
			item(
				378,
				"The Team Captain",
				"head",
				"player/items/soldier/soldier_officer"
			),
		],
		medic: [],
		pyro: [],
		scout: [
			item(
				449,
				"The Winger",
				"secondary",
				`${C_MODELS}/c_winger_pistol/c_winger_pistol`
			),
			item(106, "Bonk Helm", "head", "player/items/scout/bonk_helmet"),
		],
		sniper: [],
		soldier: [],
		spy: [],
	},
	fetchedAt: "2026-12-23T00:00:00.000Z",
	private: false,
	stale: false,
	steamId: "76561198000000006",
};
const VIEWS_3D = [
	{ height: 900, width: 1440 },
	{ height: 1180, width: 820 },
	{ height: 844, width: 390 },
].flatMap((size) =>
	(["light", "dark"] as const).map((theme) => ({ size, theme }))
);
/** A class, the slot in its hands, and what the canvas says it holds. */
const HANDS = [
	["Heavy", "Primary", MINIGUN],
	["Scout", "Secondary", "The Winger"],
	["Engineer", "Melee", "The Southern Hospitality"],
] as const;

async function routeModels(page: Page) {
	await page.route(MODELS, async (route) => {
		const { pathname, search } = new URL(route.request().url());
		const live = await fetch(`${LIVE}${pathname}${search}`);
		await route.fulfill({
			body: Buffer.from(await live.arrayBuffer()),
			contentType: live.headers.get("content-type") ?? undefined,
			status: live.status,
		});
	});
	await page.route("**/api/tf2/steam/me/equipped", (route) =>
		route.fulfill({ json: EQUIPPED })
	);
}

if (SHOTS) {
	test("the player holds the weapon of the chosen slot in 3D (#1642)", async ({
		browser,
	}, info) => {
		test.setTimeout(900_000);
		giveWeapons(ROLE_USERS.user2);
		for (const { size, theme } of VIEWS_3D) {
			const touch = size.width < 1024;
			const { api, context, page } = await openSession(browser, "user2", {
				touch,
			});
			const press = (target: Locator) =>
				touch ? target.tap() : target.click();
			await page.setViewportSize(size);
			await forceTheme(page, theme);
			await routeModels(page);
			await clearRewards(api);
			await page.goto("/loadout");
			const weapons = itemsPart(page);
			for (const [cls, slot, weapon] of HANDS) {
				await press(weapons.getByRole("button", { exact: true, name: cls }));
				const tile = weapons.getByRole("button", {
					name: new RegExp(`^${slot}: `),
				});
				await press(tile);
				if (weapon === MINIGUN) {
					const kept = await keptPrimaries(page, press);
					await press(kept.getByText(MINIGUN).first());
				}
				await closePicker(page, press);
				await expect(tile).toHaveAccessibleName(new RegExp(weapon));
				await expect(weapons.locator('[data-merc="ready"]')).toBeVisible({
					timeout: 60_000,
				});
				await weapons.evaluate((card) => card.scrollIntoView());
				await page.evaluate(() => window.scrollBy(0, -80));
				await look(
					page,
					info,
					`1642-${cls}-${slot}-${size.width}-${theme}`.toLowerCase()
				);
			}
			const cleared = await api.send("PUT", HEAVY_PRIMARY, {
				inventoryId: null,
			});
			expect(cleared.status).toBe(200);
			await context.close();
		}
	});
}
