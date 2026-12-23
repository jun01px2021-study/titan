// Weapons kept from MvM on the site, at desktop 1440 and phone 390: the
// inventory shows how worn one is (#1599), and the loadout gives one to a
// class slot, with the same wear, still there after a reload (#1349). On a
// hand-started (workflow_dispatch) run it also attaches shots, as close proof.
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

/** Gives the demo user two worn weapons (src/scripts/test-weapon.ts). */
function giveWeapons(): void {
	execFileSync(
		"bun",
		["src/scripts/test-weapon.ts", "--user", ROLE_USERS.user],
		{
			cwd: join(WEB_DIR, "..", "server"),
			encoding: "utf8",
			env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
		}
	);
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
	giveWeapons();
	for (const { size, theme } of VIEWS) {
		const at = `${size.width}-${theme}`;
		const touch = size.width < 768;
		// biome-ignore lint/performance/noAwaitInLoops: one screen after the other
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
		const weapons = page.getByRole("region", { name: "Weapons" });
		const slot = weapons.getByRole("button", { name: /^Primary: / });
		await slot.scrollIntoViewIfNeeded();
		await expect(slot).toHaveAccessibleName(/1 kept weapon$/);
		await press(slot);
		const picker = page.getByRole("dialog", { name: "Heavy: primary weapon" });
		await expect(picker.getByText(WEAR)).toBeVisible();
		await look(page, info, `1349-picker-${at}`);
		const saved = page.waitForResponse(
			(r) => r.url().endsWith(HEAVY_PRIMARY) && r.request().method() === "PUT"
		);
		await press(picker.getByText(MINIGUN).first());
		expect((await saved).status()).toBe(200);
		await page.reload();
		await slot.scrollIntoViewIfNeeded();
		await expect(slot).toHaveAccessibleName(
			`Primary: Epic ${MINIGUN}, ${WEAR}, 1 kept weapon`
		);
		await look(page, info, `1349-loadout-${at}`);

		const cleared = await api.send("PUT", HEAVY_PRIMARY, { inventoryId: null });
		expect(cleared.status).toBe(200);
		await context.close();
	}
});
