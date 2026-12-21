// Proof shots of a live titan.tf page (the Web shots workflow,
// .github/workflows/web-shots.yml): 1440 and 390 wide, light and dark,
// signed out. Each shot is the top of the page; with `SHOT_SELECTOR`, also
// the page scrolled to that element and the element alone. With `SHOT_CLICK`
// (selectors split by ";;"), those are clicked in order first, so an open
// menu or drawer can be shot; one not shown at a size is skipped. Writes
// PNGs to `SHOT_OUT` (default ./shots). Runs in the Playwright image, no repo
// install.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
// biome-ignore lint/correctness/noUndeclaredDependencies: the workflow installs playwright-core next to this script in the Playwright image; the repo never does
import { chromium } from "playwright-core";

const url = process.env.SHOT_URL ?? "";
const selector = process.env.SHOT_SELECTOR ?? "";
const clicks = (process.env.SHOT_CLICK ?? "")
	.split(";;")
	.map((step) => step.trim())
	.filter(Boolean);
const prefix = (process.env.SHOT_PREFIX || "shot").replace(/[^\w-]/g, "-");
const out = process.env.SHOT_OUT || "shots";

if (!/^https:\/\/([a-z0-9-]+\.)?titan\.tf(\/|$)/.test(url)) {
	console.error(`SHOT_URL must be an https://titan.tf address, got "${url}"`);
	process.exit(64);
}
mkdirSync(out, { recursive: true });

const DEFAULT_SIZES = [
	{ height: 900, phone: false, width: 1440 },
	{ height: 844, phone: true, width: 390 },
];

/**
 * `SHOT_SIZES`, optional: "1440x900,820x1180,390x844". Under 600 wide is a
 * phone (touch, 2x); a tablet or a launcher window is shot like a desktop.
 */
const SIZE_PART = /^\s*(\d{3,4})x(\d{3,4})\s*$/;

function sizesOf(text) {
	const sizes = [];
	for (const part of text.split(",")) {
		const match = SIZE_PART.exec(part);
		if (match) {
			const width = Number(match[1]);
			sizes.push({ height: Number(match[2]), phone: width < 600, width });
		}
	}
	return sizes.length > 0 ? sizes : DEFAULT_SIZES;
}

const SIZES = sizesOf(process.env.SHOT_SIZES ?? "");
const SETTLE_MS = 6000;

const browser = await chromium.launch();
let missing = 0;
for (const theme of ["light", "dark"]) {
	for (const size of SIZES) {
		const context = await browser.newContext({
			colorScheme: theme,
			deviceScaleFactor: size.phone ? 2 : 1,
			hasTouch: size.phone,
			isMobile: size.phone,
			viewport: { height: size.height, width: size.width },
		});
		// next-themes reads its choice from localStorage "theme".
		await context.addInitScript((t) => {
			localStorage.setItem("theme", t);
		}, theme);
		const page = await context.newPage();
		await page.goto(url, { timeout: 60_000, waitUntil: "domcontentloaded" });
		await page.waitForTimeout(SETTLE_MS);
		const name = `${prefix}-${size.width}-${theme}`;
		for (const step of clicks) {
			const target = page.locator(step).first();
			if (await target.isVisible()) {
				await target.click({ timeout: 10_000 });
				await page.waitForTimeout(1500);
			} else {
				console.log(`${name}: "${step}" not shown, skipped`);
			}
		}
		await page.screenshot({ path: join(out, `${name}.png`) });
		if (selector) {
			const target = page.locator(selector).first();
			try {
				await target.scrollIntoViewIfNeeded({ timeout: 10_000 });
				await page.waitForTimeout(1500);
				await page.screenshot({ path: join(out, `${name}-in-place.png`) });
				await target.screenshot({ path: join(out, `${name}-element.png`) });
			} catch (error) {
				missing += 1;
				console.error(
					`${name}: no "${selector}" (${String(error).slice(0, 160)})`
				);
			}
		}
		await context.close();
	}
}
await browser.close();
console.log(
	`shots in ${out}${missing ? `, ${missing} without the element` : ""}`
);
