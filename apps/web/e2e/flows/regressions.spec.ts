// Runtime regressions on the seeded demo data for the events / workshop /
// servers / support / stats pages: each test pins one fixed crawl finding.
import { expect, test } from "@playwright/test";
import { BASE_URL } from "../env";
import { forceTheme } from "../fixtures";
import { loadSeedIds } from "../routes";
import { clickUntil, openSession } from "./helpers";

const ids = () => loadSeedIds().routes;

test("relative times and chart labels hydrate without text mismatches", async ({
	browser,
}) => {
	const { monitor, page } = await openSession(browser, "user");
	for (const path of [
		"/servers",
		`/servers/${ids()["servers/[slug]"]}`,
		`/forum/votes/${ids()["forum/votes/[id]"]}`,
	]) {
		monitor.reset();
		const res = await page.goto(path);
		expect(res?.status(), path).toBe(200);
		// Pages poll (servers every 5 s), so no network idle: give hydration
		// time to finish instead.
		await page.waitForLoadState("load");
		await page.waitForTimeout(1500);
		expect(monitor.hydration, path).toEqual([]);
	}
});

test("event moderation triggers are real buttons (no span with aria-expanded)", async ({
	browser,
}) => {
	const { page } = await openSession(browser, "admin");
	await page.goto(`/events/${ids()["events/[id]"]}`);
	const trigger = page
		.getByRole("button", { name: /^(Delete|Reject)$/ })
		.first();
	await expect(trigger).toBeVisible();
	// A player's badge is a span with a button's role and Tab stop: it stands
	// inside links, where a real button may not.
	await expect(
		page.locator(
			"span:is([aria-haspopup], [aria-expanded]):not([role=button][tabindex='0'])"
		)
	).toHaveCount(0);
	await trigger.click();
	await expect(page.getByRole("dialog")).toBeVisible();
});

test("events tabs use the sidebar's names", async ({ browser }) => {
	const { page } = await openSession(browser, "user");
	await page.goto("/events");
	const tabs = page.getByRole("navigation", { name: "Events" });
	await expect(
		tabs.getByRole("link", { exact: true, name: "Calendar" })
	).toHaveAttribute("href", "/calendar");
	await expect(
		tabs.getByRole("link", { exact: true, name: "Events" })
	).toHaveAttribute("aria-current", "page");
});

test("printable invoice keeps light tokens in dark mode", async ({
	browser,
}) => {
	const { page } = await openSession(browser, "user");
	await forceTheme(page, "dark");
	await page.addInitScript(() => {
		window.print = () => undefined;
	});
	await page.goto(
		`/servers/sponsored/invoices/${ids()["servers/sponsored/invoices/[number]"]}/print`
	);
	await expect(page.locator("html")).toHaveClass(/dark/);
	const sheet = page.locator("div.light.fixed");
	await expect(sheet).toBeVisible();
	// The sheet re-applies the light tokens: its muted grey differs from the
	// page's dark one (the build may rewrite oklch() as lab(), so compare).
	const [sheetMuted, pageMuted] = await sheet.evaluate((el) => [
		getComputedStyle(el).getPropertyValue("--muted-foreground").trim(),
		getComputedStyle(document.documentElement)
			.getPropertyValue("--muted-foreground")
			.trim(),
	]);
	expect(sheetMuted).not.toBe("");
	expect(sheetMuted).not.toBe(pageMuted);
});

test("workshop status badges over thumbnails have a solid surface", async ({
	browser,
}) => {
	const { page } = await openSession(browser, "user");
	await page.goto("/workshop");
	const badges = page.locator(".absolute.top-2.left-2 [data-slot=badge]");
	const count = await badges.count();
	test.skip(count === 0, "no reviewed submissions on the first page");
	const backgrounds = await badges.evaluateAll((els) =>
		els.map((el) => getComputedStyle(el).backgroundColor)
	);
	expect(backgrounds).toHaveLength(count);
	expect(backgrounds).not.toContain("rgba(0, 0, 0, 0)");
});

test("world map: the countries are in the HTML, its shapes a file of our own; the view switch is a link", async ({
	browser,
}) => {
	test.setTimeout(150_000);
	const { api, page } = await openSession(browser, "user");
	// The globe is drawn in the browser; the list beside it needs no script.
	const html = await (await page.request.get("/worldmap")).text();
	const [, list = ""] = html.split('aria-label="Players by country"');
	const [rows] = list.split("</ol>");
	expect(rows?.match(/<li /g)?.length ?? 0).toBeGreaterThan(0);
	expect(rows).not.toContain("No players yet.");
	// The outlines are a file of the site, not part of a client JS chunk.
	const shapes = await api.get<{ features: unknown[] }>(
		"/maps/countries-110m.json"
	);
	expect(shapes.status).toBe(200);
	expect(shapes.body.features.length).toBeGreaterThan(100);
	await page.goto("/worldmap");
	const range = page.getByRole("navigation", { name: "Time range" });
	// The globe keeps a test machine without a graphics card busy for seconds.
	await clickUntil(
		range.getByRole("link", { name: /^24H/ }),
		range.locator('a[aria-current="page"]', { hasText: /^24H/ }),
		60_000
	);
	await expect(page).toHaveURL(/view=24h/);
});

test("retired Novus MvM pages redirect to renown.tf", async ({ request }) => {
	for (const path of ["/novus", "/novus/missions/x", "/servers/novus"]) {
		const res = await request.get(`${BASE_URL}${path}`, { maxRedirects: 0 });
		expect(res.status(), path).toBe(307);
		expect(new URL(res.headers().location ?? "").href, path).toBe(
			"https://renown.tf/"
		);
	}
});

test("signing in from an admin page comes back to that page", async ({
	browser,
}) => {
	const context = await browser.newContext({ baseURL: BASE_URL });
	const page = await context.newPage();
	await page.goto("/admin/alerts");
	await expect(page).toHaveURL(/\/login\?callbackURL=%2Fadmin%2Falerts$/);
	await context.close();
});

test("coinflips and the Super Jackpot use the casino sub-navigation", async ({
	browser,
}) => {
	const { page } = await openSession(browser, "user");
	for (const [base, current] of [
		["/arcade/coinflips", "/arcade/coinflips/history"],
		["/arcade/jackpot", "/arcade/jackpot/fair"],
	] as const) {
		await page.goto(current);
		const nav = page.locator("nav").filter({ hasText: "Provably fair" });
		await expect(nav.getByRole("link", { name: "Play" })).toHaveAttribute(
			"href",
			base
		);
		await expect(nav.getByRole("link", { name: "History" })).toHaveAttribute(
			"href",
			`${base}/history`
		);
	}
});

test("forum comments page by cursor; the thread page shows the first page", async ({
	browser,
}) => {
	const { api, monitor, page } = await openSession(browser, "user");
	interface CommentPage {
		items: { html: string; id: string; replies: unknown[] }[];
		nextCursor?: string | null;
		total: number;
	}
	const feed = await api.get<{ items: { id: string }[] }>(
		"/api/forum/threads?feed=recent&limit=50"
	);
	let threadId = "";
	let all: CommentPage | null = null;
	for (const t of feed.body.items ?? []) {
		const res = await api.get<CommentPage>(
			`/api/forum/threads/${t.id}/comments?limit=100`
		);
		if (res.body.total >= 2) {
			threadId = t.id;
			all = res.body;
			break;
		}
	}
	test.skip(!all, "no seeded thread with two comments — reseed");
	if (!all) {
		return;
	}
	// limit=1 walks the same top-level comments, one page each.
	const walked: string[] = [];
	let cursor: string | null | undefined;
	do {
		const q: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
		const res = await api.get<CommentPage>(
			`/api/forum/threads/${threadId}/comments?limit=1${q}`
		);
		expect(res.status).toBe(200);
		expect(res.body.total).toBe(all.total);
		walked.push(...res.body.items.map((c) => c.id));
		cursor = res.body.nextCursor;
	} while (cursor && walked.length <= all.total);
	expect(walked).toEqual(all.items.map((c) => c.id));

	await page.goto(`/forum/thread/${threadId}`);
	await expect(
		page.getByRole("heading", { name: new RegExp(`^${all.total} repl`) })
	).toBeVisible();
	// Fewer than one page (50): everything is shown, no "Load more".
	await expect(page.getByTestId("comments-load-more")).toHaveCount(0);
	expect(monitor.consoleErrors).toEqual([]);
});

test("public search answers from index-bounded queries", async ({
	browser,
}) => {
	const { api } = await openSession(browser, "user");
	const res = await api.get<{ sections: { key: string; items: unknown[] }[] }>(
		"/api/core/search?q=Pyro"
	);
	expect(res.status).toBe(200);
	const players = res.body.sections.find((s) => s.key === "players");
	// Seeded user u06 "Pyrolysis": a name prefix match.
	expect(players?.items.length).toBeGreaterThan(0);
	const users = await api.get<{ items: { name: string }[] }>(
		"/api/core/search/users?q=pyro"
	);
	expect(users.body.items.map((u) => u.name)).toContain("Pyrolysis");
});
