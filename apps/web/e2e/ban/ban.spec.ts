// The ban lockout (#835), as a banned demo player sees it, on a desktop and on
// a phone: staff ban a player who is signed in, every page of that open
// session turns into the ban page, the appeal goes out and reaches the staff,
// and the lifted ban opens the site again without a new sign-in. It leaves
// demo players with a ban record, so it runs alone and is no part of a full
// run.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, type Locator, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS, SCREENSHOT_DIR } from "../env";
import { forceTheme } from "../fixtures";
import { type Api, me, openSession } from "../flows/helpers";
import { loadSeedIds } from "../routes";

const SHOTS = join(SCREENSHOT_DIR, "ban");
const WALKS = [
	{ name: "desktop", role: "user", size: { height: 900, width: 1440 } },
	{ name: "phone", role: "user2", size: { height: 844, width: 390 } },
] as const;
const REASON = "Wallhack, seen by two staff members";
const APPEAL =
	"I was spectating the whole round and called what I saw. Please check the demo.";
const TITLE = "You Are Banned From this Website";
const APPEAL_TITLE = /^Your appeal #\d+$/;
const BANNED_URL = /\/banned$/;
/** Pages a banned player tries: each one has to end on the ban page. */
const PAGES = [
	"/",
	"/inventory",
	"/market",
	"/collection",
	"/servers",
	"/settings",
];
/** What the API refuses while the ban lasts. */
const REFUSED = [
	"/api/core/sessions",
	"/api/core/notifications",
	"/api/inventory/chests",
	"/api/support/tickets",
];

/** The answers of the routes above, as "status code". */
async function answers(api: Api): Promise<string[]> {
	const all = await Promise.all(
		REFUSED.map((path) => api.get<{ error?: { code?: string } } | null>(path))
	);
	return all.map(({ body, status }) =>
		status === 200 ? "200" : `${status} ${body?.error?.code}`
	);
}

const same = (text: string) => REFUSED.map(() => text);

test.beforeAll(() => {
	mkdirSync(SHOTS, { recursive: true });
});

test.describe.configure({ mode: "default" });

for (const { name, role, size } of WALKS) {
	test(`a ban locks an open session until it is lifted (#835, ${name})`, async ({
		browser,
	}) => {
		test.setTimeout(240_000);
		// Nothing here may ever touch a real player: a local site, a seeded one.
		expect(["127.0.0.1", "localhost"]).toContain(new URL(BASE_URL).hostname);
		const player = loadSeedIds().people.find(
			(person) => person.key === ROLE_USERS[role]
		);
		if (!player) {
			throw new Error("the demo player is missing");
		}
		const touch = size.width < 768;
		const staff = await openSession(browser, "mod");
		const { api, context, page } = await openSession(browser, role, { touch });
		const press = (on: Locator) => (touch ? on.tap() : on.click());
		const shoot = async (step: string) => {
			await page.waitForTimeout(600);
			await page.screenshot({
				animations: "disabled",
				path: join(SHOTS, `${step}-${name}.png`),
			});
		};
		await page.setViewportSize(size);
		await forceTheme(page, "dark");
		expect((await me(api)).profile.steamId).toBe(player.steamId);
		expect(await answers(api)).toEqual(same("200"));

		// 1. The player has a page open when staff ban them.
		await page.goto("/inventory");
		await expect(page).toHaveURL(/\/inventory/);
		const ban = await staff.api.send(
			"POST",
			`/api/admin/users/${player.id}/ban`,
			{ expiresInDays: 3, reason: REASON }
		);
		expect(ban.status, JSON.stringify(ban.body)).toBe(200);

		// 2. The session stays, and the API refuses it (answers are kept 10 s).
		await expect
			.poll(() => answers(api), { timeout: 30_000 })
			.toEqual(same("403 BANNED"));

		// 3. Every page ends on the ban page, with the reason and the end.
		const title = page.getByRole("heading", { name: TITLE });
		for (const path of PAGES) {
			// The open page moves to the ban page by itself, also halfway a goto.
			await page.goto(path).catch(() => null);
			await expect(page, path).toHaveURL(BANNED_URL, { timeout: 30_000 });
			await expect(title, path).toBeVisible();
		}
		await expect(page.getByText(REASON)).toBeVisible();
		await expect(page.getByText("Expires")).toBeVisible();
		await shoot("01-banned");

		// 4. The rules stay open.
		await page.goto("/rules");
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		await expect(page).toHaveURL(/\/rules$/);
		await shoot("02-rules-stay-open");

		// 5. The appeal, written on the ban page.
		await page.goto("/banned");
		await page.getByLabel("Appeal this ban").fill(APPEAL);
		await shoot("03-appeal-form");
		await press(page.getByRole("button", { name: "Send appeal" }));
		const sent = page.getByRole("heading", { name: APPEAL_TITLE });
		await expect(sent).toBeVisible({ timeout: 30_000 });
		await expect(page.getByText(APPEAL)).toBeVisible();
		await sent.scrollIntoViewIfNeeded();
		await shoot("04-appeal-sent");
		const number = (await sent.textContent())?.split("#").at(1);

		// 6. The staff see it whole in the list, with the decision in place.
		await forceTheme(staff.page, "dark");
		await staff.page.goto("/admin/ban-appeals");
		const card = staff.page
			.getByRole("listitem")
			.filter({ has: staff.page.locator(`h2 a[href$="/${number}"]`) });
		await card.scrollIntoViewIfNeeded({ timeout: 30_000 });
		await expect(card.getByText(APPEAL)).toBeVisible({ timeout: 30_000 });
		await expect(card.getByText(REASON).first()).toBeVisible();
		for (const answer of ["Accept", "Shorten", "Deny"]) {
			await expect(
				card.getByRole("button", { exact: true, name: answer })
			).toBeVisible();
		}
		await staff.page.waitForTimeout(600);
		await staff.page.screenshot({
			animations: "disabled",
			path: join(SHOTS, `05-staff-list-${name}.png`),
		});
		// Links lead to its own page, which shows the same.
		await staff.page.goto(`/admin/ban-appeals/${number}`);
		await expect(staff.page.getByText(APPEAL).first()).toBeVisible();
		await staff.page.waitForTimeout(600);
		await staff.page.screenshot({
			animations: "disabled",
			path: join(SHOTS, `05-staff-see-the-appeal-${name}.png`),
		});

		// 7. The ban is lifted: the same session works again, no new sign-in.
		const lift = await staff.api.send<{ pending: boolean }>(
			"POST",
			`/api/admin/users/${player.id}/unban`,
			{ reason: "The demo shows no wallhack" }
		);
		expect(lift.status, JSON.stringify(lift.body)).toBe(200);
		expect(lift.body.pending).toBe(false);
		await expect
			.poll(() => answers(api), { timeout: 30_000 })
			.toEqual(same("200"));
		await page.goto("/inventory");
		await expect(page).toHaveURL(/\/inventory/);
		await expect(title).toBeHidden();
		await shoot("06-open-again");

		await context.close();
		await staff.context.close();
	});
}
