// What the walks over weapons kept from MvM share: the weapons themselves, and
// their models, which the test site does not have.
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { WEB_DIR } from "../env";

export const MINIGUN = "Giant Heavy's Minigun";

const LIVE = "https://titan.tf";
export const MODELS = /\/(?:assets\/tf|api\/tf2-data\/files)\//u;

/** Gives a demo user two worn weapons (src/scripts/test-weapon.ts). */
export function giveWeapons(user: string): void {
	execFileSync("bun", ["src/scripts/test-weapon.ts", "--user", user], {
		cwd: join(WEB_DIR, "..", "server"),
		encoding: "utf8",
		env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
	});
}

/** TF2's models, from the live site. */
export async function liveModels(page: Page): Promise<void> {
	await page.route(MODELS, async (route) => {
		const { pathname, search } = new URL(route.request().url());
		const live = await fetch(`${LIVE}${pathname}${search}`);
		await route.fulfill({
			body: Buffer.from(await live.arrayBuffer()),
			contentType: live.headers.get("content-type") ?? undefined,
			status: live.status,
		});
	});
}
