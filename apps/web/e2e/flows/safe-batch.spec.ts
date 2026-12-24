// Break the Safe random tries as one server call (#1199): a batch where no
// code works and a batch that opens the safe, at desktop 1440 and phone 390,
// both in the result window of bulk jobs (#1721), with the shots and the API
// answers attached to the report.
// The seeded safe's code comes from the dev-only test-safe script; the batch
// request is aimed at known codes so the win is certain, and the server runs
// it as usual (charges, attempt rows, the new safe).
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS, storageStateFor, WEB_DIR } from "../env";
import { routeDemoCdn } from "../fixtures";

interface TestSafe {
	code: number;
	safeId: string;
	spare: number[];
}

const SIZES = [
	{ height: 900, name: "desktop-1440", phone: false, width: 1440 },
	{ height: 844, name: "phone-390", phone: true, width: 390 },
] as const;

/** Tops up the user's lucky coins and reads the active safe. */
function testSafe(lucky: number): TestSafe {
	const out = execFileSync(
		"bun",
		[
			"src/scripts/test-safe.ts",
			"--user",
			ROLE_USERS.user,
			"--lucky",
			String(lucky),
			"--spare",
			"20",
		],
		{
			cwd: join(WEB_DIR, "..", "server"),
			encoding: "utf8",
			env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
		}
	);
	return JSON.parse(out.trim().split("\n").at(-1) ?? "{}") as TestSafe;
}

/** Sends the next batch as these codes instead of `count` random ones. */
async function aim(page: Page, codes: number[]) {
	await page.unroute("**/api/casino/safe/try-batch");
	await page.route("**/api/casino/safe/try-batch", async (route) => {
		const body = route.request().postDataJSON() as { safeId?: string };
		await route.continue({
			postData: JSON.stringify({ codes, safeId: body.safeId }),
		});
	});
}

/** The dial's spin and the window after it, on a slow graphics card. */
const RESULT_MS = 15_000;

async function runBatch(page: Page, size: number) {
	await page
		.getByRole("group", { name: "Number of random tries" })
		.getByRole("button", { exact: true, name: String(size) })
		.click();
	const answer = page.waitForResponse(
		(r) =>
			r.url().includes("/api/casino/safe/try-batch") &&
			r.request().method() === "POST"
	);
	await page
		.getByRole("button", { name: `Try ${size} random codes for` })
		.click();
	const res = await answer;
	expect(res.status()).toBe(200);
	return (await res.json()) as Record<string, unknown>;
}

test("safe: random tries run as one batch, at 1440 and 390", async ({
	browser,
}, testInfo) => {
	test.setTimeout(240_000);
	for (const size of SIZES) {
		const safe = testSafe(100);
		const context = await browser.newContext({
			baseURL: BASE_URL,
			hasTouch: size.phone,
			isMobile: size.phone,
			storageState: storageStateFor("user"),
			viewport: { height: size.height, width: size.width },
		});
		const page = await context.newPage();
		await routeDemoCdn(page);
		await page.goto("/arcade/breakthesafe");

		// No code works: 10 untried codes that do not open the safe.
		await aim(page, safe.spare.slice(0, 10));
		const none = await runBatch(page, 10);
		expect(none).toMatchObject({ result: "failed", spent: 50, stop: null });
		const noneText = page
			.getByRole("status")
			.filter({ hasText: "None of the 10 codes worked." });
		// The dial turns to its end first.
		await expect(noneText).toBeVisible({ timeout: RESULT_MS });
		await noneText.scrollIntoViewIfNeeded();
		await testInfo.attach(`${size.name}-none.png`, {
			body: await page.screenshot(),
			contentType: "image/png",
		});
		await testInfo.attach(`${size.name}-none.json`, {
			body: JSON.stringify(none, null, 2),
			contentType: "application/json",
		});
		await page.keyboard.press("Escape");
		await expect(noneText).toBeHidden();

		// A win: four untried codes, then the safe's code; the batch stops there.
		const codes = [...safe.spare.slice(10, 14), safe.code];
		await aim(page, codes);
		const win = await runBatch(page, 5);
		expect(win).toMatchObject({
			codes,
			result: "unlocked",
			spent: 25,
			stop: "won",
			winningCode: safe.code,
		});
		const winText = page
			.getByRole("status")
			.filter({ hasText: "opened the safe!" });
		await expect(winText).toBeVisible({ timeout: RESULT_MS });
		await winText.scrollIntoViewIfNeeded();
		await testInfo.attach(`${size.name}-win.png`, {
			body: await page.screenshot(),
			contentType: "image/png",
		});
		await testInfo.attach(`${size.name}-win.json`, {
			body: JSON.stringify(win, null, 2),
			contentType: "application/json",
		});
		await context.close();
	}
});
