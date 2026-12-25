// The "!" marks of the whole site (#1869), on the real pages with a seeded
// account: each leads from the sidebar to the tab to the exact card, says why,
// and clears once the thing is seen or done. With pictures for the issue.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { BASE_URL } from "../env";
import { clearRewards, openSession, type Session } from "../flows/helpers";
import { onlyLocal, SLOW } from "../social-proof/kit";
import {
	DESKTOP,
	expectMark,
	expectNoMark,
	expectSeen,
	newsOf,
	PHONE,
	shoot,
	waiting,
} from "./kit";
import { acceptItems, seedFarm, seedMarks } from "./seed";

// In order, one player: a page that was opened has nothing new any more.
test.describe.configure({ mode: "default" });

const SEEDED = [
	"arcade",
	"bought",
	"dailies",
	"guild-contracts",
	"guild-posts",
	"guilds",
	"lottery",
	"messages",
	"offers",
	"orders",
	"outpost",
	"sold",
	"votes",
	"weapon-votes",
	"withdrawals",
	"workshop",
];
const MENU_BUTTON = /^Menu and account/;
const DAILY = "Your daily reward is ready";
const REQUEST = "Someone asks to join your guild";
const CHECK_IN = "Your daily farm check-in is open";
const ENDING = "A trade post of yours ends soon";
const OFFER = "A trade offer waits for your answer";
const ITEMS = "Your withdrawn items wait on Steam";
const MESSAGES = /\d+ conversations? with new messages/;
const COMMENTS = /\d+ trades? with new comments/;
const VOTES = /\d+ new votes?/;
const WEAPONS = /\d+ new weapon votes?/;
const OTHER_LIST = /^x1000 MvM weapons \(\d+\)$/;
const OTHER_URL = /list=x1000-mvm/;
const CONTRACTS = /\d+ new guild contracts?/;
const POSTS = /\d+ new guild posts?/;
const WORKSHOP = /\d+ submissions? with news/;
const RESULTS = /\d+ lottery results?/;
const SOLD = /\d+ items? sold/;

let session: Session;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(240_000);
	onlyLocal();
	seedMarks();
	session = await openSession(browser, "user");
	const { api, context, page } = session;
	await page.setViewportSize(DESKTOP);
	await context.addCookies([
		{ name: "titan-rail-open", url: BASE_URL, value: "1" },
	]);
	await clearRewards(api);
	// The lists everybody shares are kept for a minute.
	await expect
		.poll(
			async () => {
				const news = await newsOf(api);
				return SEEDED.filter((id) => !news.has(id));
			},
			{ intervals: [3000], timeout: 150_000 }
		)
		.toEqual([]);
});

test.beforeEach(() => {
	test.setTimeout(240_000);
});

test.afterAll(async () => {
	await session.context.close();
});

const rail = (page: Page) => page.locator("#site-rail");
const row = (page: Page, href: string) =>
	rail(page).locator(`a[href="${href}"]`).first();

async function open(path: string): Promise<Page> {
	const { page } = session;
	await page.goto(path);
	await expect(page.getByRole("main").first()).toBeVisible(SLOW);
	return page;
}

test("the sidebar and the phone's menu show every section's mark", async () => {
	const page = await open("/settings");
	await expectMark(row(page, "/guilds"), REQUEST);
	await expectMark(row(page, "/contracts"), DAILY);
	await expectMark(row(page, "/outpost"), ENDING);
	// A row above others gives the first reasons only: print what each says.
	const names = await rail(page)
		.locator("a[href^='/']")
		.evaluateAll((all) =>
			all.map((a) => `${a.getAttribute("href")}: ${a.textContent}`)
		);
	process.stdout.write(`${names.join("\n")}\n`);
	for (const href of ["/arcade", "/market", "/workshop"]) {
		await expect
			.soft(row(page, href).locator(".sr-only").first(), href)
			.toBeAttached(SLOW);
	}
	await shoot(page, "sidebar", [DESKTOP]);

	await page.setViewportSize(PHONE);
	const button = page.getByRole("button", { name: MENU_BUTTON });
	await expect(button).toBeVisible(SLOW);
	await expect(button).toHaveAccessibleName(/[Mm]enu and account, ./);
	await shoot(page, "phone-bar", [PHONE]);
	const drawer = page.getByTestId("mobile-nav-scroll");
	await expect(async () => {
		if (!(await drawer.isVisible())) {
			await button.click({ timeout: 5000 });
		}
		await expect(drawer).toBeVisible({ timeout: 5000 });
	}).toPass({ timeout: 45_000 });
	await expectMark(drawer, REQUEST);
	await shoot(page, "phone-menu", [PHONE]);
	await page.setViewportSize(DESKTOP);
});

test("the sidebar still drags wider and narrower with its marks", async () => {
	const page = await open("/settings");
	const handle = page.getByRole("separator", { name: "Resize sidebar" });
	await expect(handle).toBeVisible(SLOW);
	const width = async () => (await rail(page).boundingBox())?.width ?? 0;
	const drag = async (by: number) => {
		const box = await handle.boundingBox();
		if (!box) {
			throw new Error("the handle has no place");
		}
		const x = box.x + box.width / 2;
		await page.mouse.move(x, 400);
		await page.mouse.down();
		await page.mouse.move(x + by, 400, { steps: 8 });
		await page.mouse.up();
	};
	const inside = async () => {
		const mark = await row(page, "/guilds").boundingBox();
		return (mark?.x ?? 0) + (mark?.width ?? 0) <= (await width());
	};
	const start = await width();
	await drag(80);
	await expect.poll(width).toBeGreaterThan(start + 40);
	expect(await inside()).toBe(true);
	await expectMark(row(page, "/guilds"), REQUEST);
	await shoot(page, "sidebar-wide", [DESKTOP]);
	await drag(-130);
	await expect.poll(width).toBeLessThan(start);
	expect(await inside()).toBe(true);
	await expectMark(row(page, "/guilds"), REQUEST);
	await shoot(page, "sidebar-narrow", [DESKTOP]);
	await handle.dblclick();
	await expect.poll(width).toBeCloseTo(start, 0);
});

/** The page scrolled to one part, which has another place on each width. */
async function shootAt(page: Page, part: Locator, name: string) {
	for (const size of [PHONE, DESKTOP]) {
		await page.setViewportSize(size);
		await part.evaluate((el) => el.scrollIntoView({ block: "start" }));
		await page.evaluate(() => window.scrollBy(0, -90));
		await shoot(page, name, [size]);
	}
}

/** "New" on an entry in the page itself. */
const newIn = (where: Locator) =>
	expect(where.getByText("New", { exact: true }).first()).toBeVisible(SLOW);

test("Guilds: this week's contracts and a post, from the tab to the card", async () => {
	const { api } = session;
	const board = await open("/guilds");
	const main = board.getByRole("main");
	await expectMark(main, CONTRACTS);
	await expectMark(main, POSTS);
	await shoot(board, "guilds");
	const market = await open("/contracts/market");
	await expectMark(
		market.getByRole("navigation", { name: "Contract types" }),
		CONTRACTS
	);
	await shoot(market, "contracts-guild-tab");

	const page = await open("/guilds/OWL");
	await newIn(page.locator("#guild-contracts"));
	await newIn(page.locator("#posts"));
	await shootAt(page, page.locator("#guild-contracts"), "guild-contracts");
	await shootAt(page, page.locator("#posts"), "guild-posts");
	await expectSeen(api, "guild-contracts", "guild-posts");
	const again = await open("/guilds");
	await expectNoMark(again.getByRole("main"), CONTRACTS);
	await shoot(again, "guilds-seen");
});

test("Guilds: a request to join, from the tab to the row", async () => {
	const { api } = session;
	const board = await open("/guilds");
	await expectMark(board.getByRole("main"), REQUEST);
	const page = await open("/guilds/OWL/manage");
	const main = page.getByRole("main");
	await expectMark(main, REQUEST);
	const accept = main.getByRole("button", { name: "Accept" }).first();
	await accept.scrollIntoViewIfNeeded();
	await shoot(page, "guild-request");
	await accept.click();
	await expect.poll(() => waiting(api, "guilds"), SLOW).toEqual([]);
	await expectNoMark(row(page, "/guilds"), REQUEST);
	await shoot(page, "guild-request-done", [DESKTOP]);
});

test("Arcade: the farm, Fort Fortune and a drawn lottery", async () => {
	const { api } = session;
	const lobby = await open("/arcade");
	await expectMark(lobby.getByRole("main"), CHECK_IN);
	await shoot(lobby, "arcade");
	await expectSeen(api, "arcade");

	const page = await open("/arcade/farm");
	const tools = page.getByRole("navigation", { name: "Farm tools" });
	const daily = tools.getByRole("button", { name: /Daily/ });
	await expectMark(tools, CHECK_IN);
	await shoot(page, "farm");
	const checkIn = page.getByRole("button", { exact: true, name: "Check in" });
	await expect(async () => {
		if (!(await checkIn.isVisible())) {
			await daily.click({ timeout: 5000 });
		}
		await expect(checkIn).toBeVisible({ timeout: 5000 });
	}).toPass({ timeout: 45_000 });
	await checkIn.click();
	await expect
		.poll(() => waiting(api, "arcade"), SLOW)
		.not.toContain("farm-check-in");
	await expectNoMark(tools, CHECK_IN);

	const lottery = await open("/arcade/lottery");
	await expectMark(lottery.getByRole("main"), RESULTS);
	await shoot(lottery, "lottery");
});

test("Workshop and forum: answers on your submissions, new votes and weapon votes", async () => {
	const { api } = session;
	const hub = await open("/workshop");
	await expectMark(hub.locator("body"), WORKSHOP);
	await expectMark(hub.getByRole("main"), WEAPONS);
	await shoot(hub, "workshop");
	const mine = await open("/workshop/mine");
	await expect(
		mine.getByRole("main").getByText("New", { exact: true }).first()
	).toBeVisible(SLOW);
	await shoot(mine, "workshop-mine");
	await expectSeen(api, "workshop");
	const before = await newsOf(api);
	expect(before.get("votes")?.count).toBeGreaterThan(0);
	// The votes are a tab of the forum (#1923): its row in the open Community.
	const forum = await open("/forum");
	await expectMark(rail(forum), VOTES);
	await expectMark(forum.getByRole("main"), VOTES);
	const votes = await open("/forum/votes");
	await expect(
		votes.getByRole("main").getByText("New", { exact: true }).first()
	).toBeVisible(SLOW);
	await shoot(votes, "votes");
	await expectSeen(api, "votes");
	const weapons = await open("/workshop/balance");
	await newIn(weapons.getByRole("main"));
	await shoot(weapons, "weapon-votes");
	await expectSeen(api, "weapon-votes");
	// One list is open at a time: the page leads to what is new in another.
	await weapons.getByRole("link", { name: OTHER_LIST }).click();
	await expect(weapons).toHaveURL(OTHER_URL);
	await newIn(weapons.getByRole("main"));
	await shoot(weapons, "weapon-votes-other");
});

test("Market: a sale, a filled order, one that ran out and an offer", async () => {
	const { api } = session;
	const market = await open("/market");
	await expectMark(market.getByRole("main"), SOLD);
	await shoot(market, "market");
	const orders = await open("/market/orders");
	await shoot(orders, "market-orders");
	const sold = await open("/market/orders/sold");
	await shoot(sold, "market-sold");
	await expectSeen(api, "sold");
	const trading = await open("/trading");
	await expectMark(trading.getByRole("main"), OFFER);
	await shoot(trading, "trade-offers");
	expect(await waiting(api, "offers")).toContain("trade-offer");
});

test("Outpost: new comments and a post about to end", async () => {
	const { api } = session;
	const board = await open("/outpost");
	const lists = board.getByRole("navigation", { name: "Outpost lists" });
	await expectMark(lists, COMMENTS);
	await expectMark(lists, ENDING);
	await shoot(board, "outpost");
	const mine = await open("/outpost/mine");
	await expectMark(mine.getByRole("main"), ENDING);
	await shoot(mine, "outpost-mine");
	await expectSeen(api, "outpost");
	// Looking at it is not enough: the post still ends.
	expect(await waiting(api, "outpost")).toContain("post-ending");
	await expectMark(row(mine, "/outpost"), ENDING);
});

test("Chat: a private message, from the sidebar to the conversation", async () => {
	const { api } = session;
	const page = await open("/messages");
	await expectMark(row(page, "/chat"), MESSAGES);
	const conversation = page
		.getByRole("main")
		.locator('a[href^="/messages/"]')
		.filter({ hasText: "Up for a round of payload tonight?" });
	await expectMark(conversation, /^1 unread$/);
	await shoot(page, "messages");
	await conversation.click();
	await expect(page).toHaveURL(/\/messages\/\d+/, SLOW);
	// The list stays beside the conversation, with this player marked.
	await expect(conversation).toHaveAttribute("aria-current", "page");
	await expectSeen(api, "messages");
	const again = await open("/messages");
	await expectNoMark(row(again, "/chat"), MESSAGES);
	await expectNoMark(again.getByRole("main"), /^1 unread$/);
});

test("Bank: withdrawn items, from the sidebar to the order", async () => {
	const { api } = session;
	const page = await open("/orders");
	await expectMark(row(page, "/bank"), ITEMS);
	const pending = page.getByRole("tab", { name: /^Pending/ });
	await expectMark(pending, ITEMS);
	await pending.click();
	const main = page.getByRole("main");
	const offer = main.locator('a[href*="/tradeoffer/7000000001"]');
	await expect(offer).toBeVisible(SLOW);
	await expectMark(offer.locator(".."), ITEMS);
	await shoot(page, "bank-orders");
	const bank = await open("/bank/withdraw");
	await expectMark(bank.getByLabel("Trade offer sent"), ITEMS);
	await shoot(bank, "bank-withdraw");

	acceptItems();
	await expect.poll(() => waiting(api, "withdrawals"), SLOW).toEqual([]);
	const done = await open("/orders");
	await expectNoMark(done.locator("body"), ITEMS);
	await shoot(done, "bank-orders-done", [DESKTOP]);
});

test("Home: Quick access does what waits in place, once (#2049)", async () => {
	const { api } = session;
	seedFarm();
	const page = await open("/");
	const card = page
		.locator("section")
		.filter({ has: page.getByRole("heading", { name: "Quick access" }) });
	await expect(card.getByText(CHECK_IN)).toBeVisible(SLOW);
	await expect(card.getByText(DAILY)).toBeVisible();
	await shoot(page, "quick-access", [DESKTOP]);

	const sent: string[] = [];
	page.on("request", (request) => {
		if (request.method() === "POST" && request.url().includes("/api/farm/")) {
			sent.push(new URL(request.url()).pathname);
		}
	});
	const act = async (label: string, kind: string, why: string) => {
		const name = `${label}: ${why}`;
		// Twice at once, as a hurried finger does.
		await card.getByRole("button", { name }).dblclick();
		await expect.poll(() => waiting(api, "arcade"), SLOW).not.toContain(kind);
		await expect(card.getByText(why)).toHaveCount(0, SLOW);
		// The second click marks no words of the card.
		expect(await page.evaluate(() => String(getSelection()))).toBe("");
	};
	await act("Check in", "farm-check-in", CHECK_IN);
	await act("Harvest", "farm-harvest", "Your crop is ready to harvest");
	const water = "Your water tank is full: water your crop";
	await expect(card.getByText(water)).toBeVisible(SLOW);
	await act("Water", "farm-water", water);
	expect(sent).toEqual([
		"/api/farm/check-in",
		"/api/farm/harvest",
		"/api/farm/water",
	]);
	await shoot(page, "quick-access-done", [DESKTOP]);
	await expectNoMark(row(page, "/arcade"), CHECK_IN);

	const farm = await open("/arcade/farm");
	await expectNoMark(
		farm.getByRole("navigation", { name: "Farm tools" }),
		CHECK_IN
	);
});

test("Contracts: the daily mark leads to the reward and goes with it", async () => {
	const { api } = session;
	const contracts = await open("/contracts/daily");
	await expectMark(contracts.getByRole("main"), DAILY);
	await shoot(contracts, "contracts");
	const page = await open("/dailies");
	const main = page.getByRole("main");
	await expectMark(main, DAILY);
	await shoot(page, "dailies");
	await main
		.getByRole("button", { name: /^Claim/ })
		.first()
		.click();
	await expect
		.poll(() => waiting(api, "dailies"), SLOW)
		.not.toContain("daily-reward");
	await expectNoMark(row(page, "/contracts"), DAILY);
	await shoot(page, "dailies-done", [DESKTOP]);
});
