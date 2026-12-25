// Every list whose pages open over it (#2015): the first page in it opens in
// the dialog at its own address, Back closes it, and a refresh gets the full
// page. route-dialog.spec.ts has the rest of what the dialog does.
import { expect, type Page, type TestInfo, test } from "@playwright/test";
import type { SessionRole } from "../env";
import { quietNetwork } from "../quiet-network";
import { openSession } from "./helpers";

const SHOTS = process.env.E2E_PROOF_SHOTS === "1";
const SIZES = [
	{ height: 844, width: 390 },
	{ height: 900, width: 1440 },
];
/** Long enough for a page to answer a press; some requests here never end. */
const SETTLE_MS = 2000;

/** A list, the addresses of the pages in it, and who looks (a player). */
const LISTS: [name: string, list: string, page: RegExp, role?: SessionRole][] =
	[
		["calendar", "/calendar", /^\/calendar\/[a-f\d]{24}$/u],
		["votes", "/forum/votes", /^\/forum\/votes\/[a-f\d]{24}$/u],
		["workshop", "/workshop", /^\/workshop\/[a-f\d]{24}$/u],
		["catalog", "/items", /^\/items\/[^/]+$/u],
		["coinflips", "/arcade/coinflips", /^\/arcade\/coinflips\/\d+$/u],
		["giveaways", "/arcade/giveaways", /^\/arcade\/giveaways\/[a-f\d]{24}$/u],
		[
			"staff-bugs",
			"/admin/bug-reports",
			/^\/admin\/bug-reports\/\d+$/u,
			"admin",
		],
	];

const dialogOf = (page: Page) => page.locator("[data-route-dialog]");

async function look(page: Page, info: TestInfo, what: string) {
	if (!SHOTS) {
		return;
	}
	for (const size of SIZES) {
		await page.setViewportSize(size);
		await quietNetwork(page, SETTLE_MS);
		await info.attach(`${what}-${size.width}.png`, {
			body: await page.screenshot(),
			contentType: "image/png",
		});
	}
}

/** The address of the first link on the page that `pattern` knows. */
async function firstPageIn(page: Page, pattern: RegExp): Promise<string> {
	let found = "";
	await expect(async () => {
		const paths = await page
			.locator("main a[href]")
			.evaluateAll((links) =>
				links.map((link) => (link as HTMLAnchorElement).pathname)
			);
		found = paths.find((path) => pattern.test(path)) ?? "";
		expect(found).not.toBe("");
	}).toPass({ timeout: 15_000 });
	return found;
}

test.describe("lists whose pages open over them (#2015)", () => {
	for (const [name, list, pattern, role = "user"] of LISTS) {
		test(`${name}: open, Back, refresh`, async ({ browser }, info) => {
			test.setTimeout(120_000);
			const { context, page } = await openSession(browser, role);
			const dialog = dialogOf(page);
			await page.goto(list);
			await quietNetwork(page, SETTLE_MS);
			const path = await firstPageIn(page, pattern);
			// A coinflip you can join has "#join" behind its address.
			const links = page.locator(
				`main a[href="${path}"], main a[href^="${path}#"]`
			);
			// A list can have one link for a phone and one for a wide screen.
			const link = links.filter({ visible: true }).first();

			await link.click();
			await expect(page).toHaveURL((url) => url.pathname === path);
			await expect(
				dialog.locator("[data-slot=page-title], h1").first()
			).toBeVisible();
			await expect(links.first()).toBeAttached();
			await look(page, info, `${name}-over-list`);

			await page.goBack();
			await expect(dialog).toBeHidden();
			await expect(page).toHaveURL((url) => url.pathname === list);

			await page.goto(path);
			await expect(page.locator("main h1").first()).toBeVisible();
			await expect(dialog).toHaveCount(0);
			await context.close();
		});
	}

	test("a link in a window with its own step in the history", async ({
		browser,
	}) => {
		const { context, page } = await openSession(browser, "user");
		await page.goto("/items");
		await quietNetwork(page, SETTLE_MS);
		const path = await firstPageIn(page, /^\/items\/[^/]+$/u);

		await page.setViewportSize({ height: 844, width: 390 });
		await page.goto("/");
		await quietNetwork(page, SETTLE_MS);
		const panel = page.getByRole("dialog", { name: "Side panel" });
		await page.getByRole("button", { name: "Open the side panel" }).click();
		await expect(panel).toBeVisible();
		// What the panel links to changes by the day: a link of our own in it.
		await panel.evaluate((box, href) => {
			const link = document.createElement("a");
			link.href = href;
			link.textContent = "To the item";
			box.prepend(link);
		}, path);
		await panel.getByText("To the item").click();
		await expect(page).toHaveURL((url) => url.pathname === path);
		await expect(dialogOf(page)).toBeVisible();
		await expect(panel).toBeHidden();

		await page.goBack();
		await expect(dialogOf(page)).toBeHidden();
		await expect(page).toHaveURL((url) => url.pathname === "/");
		await expect(panel).toBeHidden();
		await context.close();
	});

	test("a form next to those pages stays a page", async ({ browser }) => {
		const { context, page } = await openSession(browser, "user");
		await page.goto("/workshop");
		await quietNetwork(page, SETTLE_MS);
		await page.locator('main a[href$="/workshop/new"]').first().click();
		await expect(page).toHaveURL((url) => url.pathname === "/workshop/new");
		await expect(page.locator("main h1")).toBeVisible();
		await expect(dialogOf(page)).toHaveCount(0);
		await context.close();
	});
});
