// #710: seasonal particles in the title bar (Settings switch and Preview,
// none under reduced motion) and Backstage's header veil that every page
// scrolls under (none of its blur under reduced transparency). Browser mock,
// as in desktop.spec.ts. SHOTS_DIR saves screenshots for the issue.
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const CHRISTMAS = new Date(2026, 11, 17, 12);
/** A day in no season. */
const NO_SEASON = new Date(2026, 10, 10, 12);
const FLAKES = 40;
const shots = process.env.SHOTS_DIR;

const PAGES = [
	"home",
	"downloads",
	"custom",
	"chat",
	"account",
	"settings",
] as const;

async function open(page: Page, hash: string, mocks: string[] = []) {
	const query = mocks.length > 0 ? `?mock=${mocks.join(",")}` : "";
	await page.goto(`/${query}#${hash}`);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await expect(page.locator("#splash")).toHaveCount(0);
}

const particles = (page: Page) => page.getByTestId("season-particles");
const seasonSwitch = (page: Page) =>
	page.getByRole("switch", { name: "Seasonal effects" });
const previewButton = (page: Page) =>
	page.getByRole("button", { name: /^Preview/ });
const body = (page: Page) => page.locator("[data-slot='page-body']:visible");
const veil = (page: Page) => page.locator("[data-slot='page-veil']:visible");

async function saveTheme(page: Page, theme: "light" | "dark") {
	await page.addInitScript((value) => {
		localStorage.setItem("theme", value);
	}, theme);
}

/**
 * The place of the first match. Asked again while there is none: a skeleton
 * can make room for the page between "it is visible" and "where is it".
 */
async function boxOf(page: Page, selector: string) {
	const target = page.locator(selector).first();
	const box = { height: 0, y: 0 };
	await expect(async () => {
		await expect(target).toBeVisible();
		const found = await target.boundingBox();
		if (!found) {
			throw new Error(`${selector} is not on screen`);
		}
		box.height = found.height;
		box.y = found.y;
	}).toPass({ timeout: 10_000 });
	return box;
}

/** Top of the box, px from the top of the window. */
async function top(page: Page, selector: string): Promise<number> {
	const box = await boxOf(page, selector);
	return box.y;
}

async function bottom(page: Page, selector: string): Promise<number> {
	const box = await boxOf(page, selector);
	return box.y + box.height;
}

test.describe("seasonal effects", () => {
	for (const theme of ["dark", "light"] as const) {
		test(`${theme}: Christmas snow falls in the title bar, and clicks go through it`, async ({
			page,
		}) => {
			await page.clock.setFixedTime(CHRISTMAS);
			await saveTheme(page, theme);
			await open(page, "downloads", ["no-auto-update", "caption-custom"]);
			await expect(particles(page)).toHaveAttribute("data-season", "christmas");
			await expect(particles(page).locator(".ln-season-flake")).toHaveCount(
				FLAKES
			);
			await expect(particles(page)).toHaveCSS("pointer-events", "none");
			// The flakes have a colour of their own on either window.
			const colours = await particles(page)
				.locator(".ln-season-flake")
				.first()
				.evaluate((flake) => ({
					flake: getComputedStyle(flake).backgroundColor,
					window: getComputedStyle(document.body).backgroundColor,
				}));
			expect(colours.flake).not.toBe(colours.window);
			// Under the strip, the title bar still takes the pointer: it drags
			// the window and double-click maximises it.
			const under = await page.evaluate(() => {
				const el = document.elementFromPoint(window.innerWidth / 2, 12);
				return el?.hasAttribute("data-tauri-drag-region") ?? false;
			});
			expect(under).toBe(true);
			await page.getByRole("button", { name: "Maximise" }).click();
			await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
			if (shots) {
				await page.screenshot({
					clip: { height: 160, width: 900, x: 0, y: 0 },
					path: `${shots}/710-title-bar-${theme}.png`,
				});
				await page.screenshot({ path: `${shots}/710-window-${theme}.png` });
			}
		});
	}

	test("the switch turns them off, and they stay off", async ({ page }) => {
		await page.clock.setFixedTime(CHRISTMAS);
		await open(page, "settings", ["no-auto-update"]);
		await expect(particles(page)).toHaveCount(1);
		await expect(seasonSwitch(page)).toBeChecked();
		await expect(page.getByText("Now: Christmas.")).toBeVisible();
		await seasonSwitch(page).click();
		await expect(seasonSwitch(page)).not.toBeChecked();
		await expect(particles(page)).toHaveCount(0);
		await page.reload();
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		await expect(seasonSwitch(page)).not.toBeChecked();
		await expect(particles(page)).toHaveCount(0);
	});

	test("Preview shows a season for a few seconds, whatever the date or the switch", async ({
		page,
	}) => {
		await page.clock.setFixedTime(NO_SEASON);
		await open(page, "settings", ["no-auto-update"]);
		await expect(page.getByText("No holiday right now.")).toBeVisible();
		await expect(particles(page)).toHaveCount(0);
		await seasonSwitch(page).click();
		await expect(seasonSwitch(page)).not.toBeChecked();
		await page.getByRole("combobox", { name: "Preview a season" }).click();
		await page.getByRole("option", { name: "Halloween" }).click();
		await previewButton(page).click();
		await expect(particles(page)).toHaveAttribute("data-season", "halloween");
		await expect(particles(page).locator(".ln-season-emoji")).toHaveCount(
			FLAKES
		);
		await expect(previewButton(page)).toHaveText("Previewing…");
		await expect(previewButton(page)).toBeDisabled();
		await expect(particles(page)).toHaveCount(0, { timeout: 10_000 });
		await expect(previewButton(page)).toHaveText("Preview");
		await expect(previewButton(page)).toBeEnabled();
	});

	test("Settings: the switch and the Preview", async ({ page }) => {
		await page.clock.setFixedTime(CHRISTMAS);
		await open(page, "settings", ["no-auto-update", "caption-custom"]);
		const row = page.getByText("Preview a season", { exact: true });
		await row.scrollIntoViewIfNeeded();
		await expect(seasonSwitch(page)).toBeInViewport();
		await expect(previewButton(page)).toBeInViewport();
		// The rows sit clear of the header veil, in both themes.
		const veilBottom = await bottom(page, "[data-slot='page-veil']");
		expect(
			(await seasonSwitch(page).boundingBox())?.y ?? 0
		).toBeGreaterThanOrEqual(veilBottom);
		for (const theme of ["dark", "light"] as const) {
			if (theme === "light") {
				await page
					.getByRole("group", { name: "Theme" })
					.getByRole("button", { name: "Light" })
					.click();
				await expect(page.locator("html")).toHaveClass(/light/);
			}
			await expect(seasonSwitch(page)).toBeChecked();
			if (shots) {
				await page.screenshot({ path: `${shots}/710-settings-${theme}.png` });
			}
		}
	});

	test("nothing falls when the system asks for reduced motion", async ({
		page,
	}) => {
		await page.clock.setFixedTime(CHRISTMAS);
		await page.emulateMedia({ reducedMotion: "reduce" });
		await open(page, "settings", ["no-auto-update", "caption-custom"]);
		await expect(
			page.getByText("Nothing falls while your system asks for reduced motion.")
		).toBeVisible();
		await expect(seasonSwitch(page)).toBeChecked();
		await expect(previewButton(page)).toBeDisabled();
		await expect(particles(page)).toHaveCount(0);
	});
});

test.describe("pages scroll under a header veil", () => {
	for (const [id, caption] of PAGES.flatMap((p) =>
		(["native", "caption-custom", "caption-overlay"] as const).map(
			(c) => [p, c] as const
		)
	)) {
		test(`${id} (${caption}): the veil is there and the content starts below it`, async ({
			page,
		}) => {
			const mocks = ["no-auto-update", "signed-in"];
			await open(page, id, caption === "native" ? mocks : [...mocks, caption]);
			await expect(veil(page)).toHaveCount(1);
			await expect(veil(page)).toHaveCSS("pointer-events", "none");
			const veilBottom = await bottom(page, "[data-slot='page-veil']:visible");
			const first = await top(
				page,
				"[data-slot='page-body']:visible > :first-child"
			);
			expect(first).toBeGreaterThanOrEqual(veilBottom - 0.5);
		});
	}

	for (const theme of ["dark", "light"] as const) {
		test(`${theme}: a page slides under its header and the veil blurs it`, async ({
			page,
		}) => {
			await saveTheme(page, theme);
			await open(page, "settings", ["no-auto-update", "caption-custom"]);
			const header = "header.ln-header";
			const headerBottom = await bottom(page, header);
			const veilBox = await veil(page).boundingBox();
			expect(veilBox).not.toBeNull();
			if (!veilBox) {
				return;
			}
			// 1.6rem taller than the header, over the top of the page body.
			expect(veilBox.y + veilBox.height - headerBottom).toBeCloseTo(25.6, 0);
			expect(veilBox.y).toBeCloseTo(await top(page, header), 0);
			const blurs = await veil(page).evaluate((el) => [
				getComputedStyle(el, "::before").backdropFilter,
				getComputedStyle(el, "::after").backdropFilter,
			]);
			expect(blurs).toEqual(["blur(3px)", "blur(14px)"]);
			const section = "[data-slot='page-body'] > section";
			expect(await top(page, section)).toBeGreaterThanOrEqual(
				veilBox.y + veilBox.height - 0.5
			);
			// Scrolled, the content passes under the header; the veil takes no
			// clicks, so what shows through its lower edge is still clickable.
			await body(page).evaluate((el) => el.scrollTo(0, 160));
			expect(await top(page, section)).toBeLessThan(headerBottom);
			const through = await page.evaluate(
				(y) =>
					document
						.elementFromPoint(600, y)
						?.closest("[data-slot='page-body']") !== null,
				veilBox.y + veilBox.height - 4
			);
			expect(through).toBe(true);
			// The heading stays over the veil.
			const heading = await page
				.getByRole("heading", { level: 1 })
				.evaluate((h) => {
					const r = h.getBoundingClientRect();
					return document
						.elementFromPoint(r.x + 4, r.y + r.height / 2)
						?.closest("h1")?.textContent;
				});
			expect(heading).toBe("Settings");
			if (shots) {
				await page.screenshot({ path: `${shots}/710-scrolled-${theme}.png` });
			}
		});
	}

	test("no blur when the system asks for reduced transparency", async ({
		page,
	}) => {
		const cdp = await page.context().newCDPSession(page);
		await cdp.send("Emulation.setEmulatedMedia", {
			features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
		});
		await open(page, "settings", ["no-auto-update"]);
		const shown = await veil(page).evaluate((el) => [
			getComputedStyle(el, "::before").display,
			getComputedStyle(el, "::after").display,
		]);
		expect(shown).toEqual(["none", "none"]);
		// The fade into the window colour stays.
		await expect(veil(page)).not.toHaveCSS("background-image", "none");
	});
});
