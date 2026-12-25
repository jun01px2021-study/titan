// A toast is as wide as what it says and sits in the middle of the page
// (#2048), on every screen size, alone and in a stack. The brand kit has one
// button per kind of toast.
import { expect, type Locator, type Page, test } from "@playwright/test";

const SIZES = {
	desktop: { height: 900, width: 1440 },
	ipad: { height: 1180, width: 820 },
	phone: { height: 844, width: 390 },
} as const;
/** `--width` in packages/ui sonner.tsx: 24rem, and a margin on a phone. */
const MAX = 384;
const MARGIN = 32;
/** The capsule's padding: around its badge, and after its text. */
const BEFORE = 10;
const AFTER = 20;

const toasts = (page: Page) => page.locator("[data-sonner-toast]");
const front = (page: Page) =>
	page.locator('[data-sonner-toast][data-front="true"]');

/** Presses a sample's button until its toast is there (the page may load). */
async function show(page: Page, label: string, text: string) {
	await expect(async () => {
		await page.getByRole("button", { exact: true, name: label }).click();
		await expect(toasts(page).filter({ hasText: text }).first()).toBeVisible({
			timeout: 2000,
		});
	}).toPass({ timeout: 30_000 });
}

/** The capsule's own box, and the free room on both sides of what is in it. */
const measure = (toast: Locator) =>
	toast.evaluate((el) => {
		const box = el.getBoundingClientRect();
		const badge = el.querySelector(".cn-toast-badge");
		const title = el.querySelector(".cn-toast-title");
		const words = document.createRange();
		words.selectNodeContents(title ?? el);
		// The page without the room kept for its scrollbar, which a browser
		// with hidden scrollbars counts in `clientWidth`.
		const layer = document.createElement("div");
		layer.style.cssText = "position:fixed;inset:0;visibility:hidden";
		document.body.append(layer);
		const area = layer.getBoundingClientRect();
		layer.remove();
		return {
			after: box.right - words.getBoundingClientRect().right,
			before: (badge ?? el).getBoundingClientRect().left - box.left,
			offCentre: box.left + box.width / 2 - (area.left + area.width / 2),
			width: box.width,
		};
	});

/** Waits until it has come in: it grows a little while it does. */
async function expectCentred(toast: Locator) {
	await expect
		.poll(async () => Math.abs((await measure(toast)).offCentre))
		.toBeLessThanOrEqual(1);
}

for (const [name, size] of Object.entries(SIZES)) {
	test(`a toast fits its text in the middle of the page, ${name} (#2048 toasts)`, async ({
		page,
	}) => {
		const most = Math.min(MAX, size.width - MARGIN);
		await page.setViewportSize(size);
		await page.goto("/brand");

		await show(page, "Copied", "Link copied");
		await expectCentred(front(page));
		// Only the capsule's own padding, no empty room after the text.
		await expect
			.poll(async () => Math.round((await measure(front(page))).before))
			.toBe(BEFORE);
		const short = await measure(front(page));
		expect(Math.abs(short.after - AFTER)).toBeLessThanOrEqual(1.5);
		expect(short.width).toBeLessThan(200);

		// A long one with a button in front, wrapped at the widest.
		await show(page, "Notification", "Trade offer received");
		await expectCentred(front(page));
		const long = await measure(front(page));
		expect(long.width).toBeGreaterThan(300);
		expect(long.width).toBeLessThanOrEqual(most + 1);

		// A short one again: open, the stack has every toast in the middle.
		await show(page, "Saved", "Settings saved");
		await front(page).hover();
		await expect(front(page)).toHaveAttribute("data-expanded", "true");
		for (const toast of await toasts(page).all()) {
			await expectCentred(toast);
		}
	});
}

test("a wide toast does not stick out behind a short one (#2048 toasts)", async ({
	page,
}) => {
	await page.setViewportSize(SIZES.desktop);
	await page.goto("/brand");
	await show(page, "Notification", "Trade offer received");
	await show(page, "Copied", "Link copied");
	const behind = page
		.locator('[data-sonner-toast][data-front="false"]')
		.filter({ hasText: "Trade offer received" });
	// Its layout width: the entrance scales the box that is painted.
	const width = await front(page).evaluate((el: HTMLElement) => el.offsetWidth);
	const shown = () =>
		behind.evaluate((el) => {
			const section = el.closest("section");
			return [
				section?.style.getPropertyValue("--front-toast-width"),
				getComputedStyle(el).clipPath.startsWith("inset(0px"),
			];
		});
	await expect.poll(shown).toEqual([`${width}px`, true]);
});

test("a progress toast keeps its width while it counts (#2048 toasts)", async ({
	page,
}) => {
	await page.setViewportSize(SIZES.desktop);
	await page.goto("/brand");
	await show(page, "Progress", "Opening chests");
	const widths = new Set<number>();
	const counts = new Set<string>();
	await expect(async () => {
		widths.add(Math.round((await measure(front(page))).width));
		counts.add(await front(page).innerText());
		expect(counts.size).toBeGreaterThan(2);
	}).toPass({ timeout: 10_000 });
	// Its entrance scales it up to the full width; after that it stays there.
	expect(Math.max(...widths)).toBe(MAX);
	expect(widths.size).toBeLessThanOrEqual(2);
});
