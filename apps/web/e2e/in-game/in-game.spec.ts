// A player signed in from the game (#1561), in the game's own browser: every
// page of the menus loads with their own data, everyday actions work, and
// what needs the normal Steam sign-in is refused with one "Continue with
// Steam". The sign-in is the real one: a one-time link of a game server.
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
	type BrowserContext,
	expect,
	type Page,
	type Response,
	test,
} from "@playwright/test";

import {
	WRITES_NEED_STEAM,
	WRITES_UNDECIDED,
} from "../../../server/src/lib/in-game/refused-writes";
import { BASE_URL, SCREENSHOT_DIR, WEB_DIR } from "../env";
import { routeDemoCdn } from "../fixtures";
import { loadSeedIds } from "../routes";
import { inDatabase } from "../two-step/kit";

/** Kritzkrieg, a demo player with Titan+ (scripts/seed-demo). */
const PLAYER = "u08";
const SHOTS = join(SCREENSHOT_DIR, "in-game");
/** The panel on a 1080p and on a 720p screen (@hype/contracts/ingame). */
const PANELS = {
	"1080p": { height: 968, width: 1440 },
	"720p": { height: 645, width: 960 },
} as const;

const NAV_FILES = [
	"arcade-pages",
	"leaderboard-pages",
	"market-pages",
	"nav-events",
	"nav-groups",
	"nav-groups-economy",
	"nav-groups-site",
];
const HREF = /href: "(\/[^"]*)"/g;
/** A page behind a switch is in no menu, and answers 404, while it is off. */
const SWITCHED = /flag: "[^"]*",[^{}]*?href: "(\/[^"]*)"/g;
/** The pages with a chat command or a row in the "Website pages" menu (#1852). */
const SCRIPTING = join(WEB_DIR, "../../game/tf/addons/sourcemod/scripting");
const GAME_PAGES = join(SCRIPTING, "titan-players/pages.sp");
const GAME_ROW = /\{ "[a-z_ ]*", "(\/[^"]*)", "/g;
const LINK = /link=(\S+)/;
const PARAM = /:[A-Za-z0-9]+/g;
const SOME_ID = "0".repeat(24);

/** Menu pages that are about the account, payments or sign-ins themselves. */
const NEEDS_STEAM: readonly string[] = [
	"/billing",
	"/servers/sponsored/billing",
	"/servers/sponsored/servers",
	"/settings/connections",
	"/settings/data",
	"/settings/sessions",
];
/** Reads Steam itself, which the test machine has no key for: it answers 503. */
const NO_STEAM_HERE = "/api/tf2/steam/me/equipped";
const OLD_LINE = "Sign in with Steam for full access";
const LINE = "This needs your normal Steam sign-in.";
const BROKEN = /couldn.t load|could not load|something went wrong/i;
const GIFT_BUTTON = /^(Done|Next)$/i;
const STEAM = "https://steamcommunity.com/openid/";

const SIGN_IN = `
	const { mintMotdLink } = await import("./src/services/game/core/motd");
	const { toServerCtx } = await import("./src/services/game/core/trust");
	const server = await db.GameServerModel.findOne({
		apiKeyHash: { $gt: "" },
		enabled: true,
		trust: "official",
	}).select("+apiKeyHash").lean();
	const now = new Date();
	await db.GamePresenceModel.updateOne(
		{ installId: "e2e-in-game", sessionId: "e2e-in-game:1" },
		{
			$set: {
				endedAt: null,
				lastSeenAt: now,
				serverId: server._id,
				steamId: user.steamId,
				userId: user._id,
			},
			$setOnInsert: { startedAt: now },
		},
		{ upsert: true }
	);
	const { url } = await mintMotdLink(
		toServerCtx(server),
		user.steamId,
		"/plus",
		server.apiKeyHash
	);
	console.log("link=" + url);
`;

const steamIdOfPlayer = () =>
	loadSeedIds().people.find((p) => p.key === PLAYER)?.steamId ?? "";

/** "<you>" in an address is the player's own SteamID64, as in the plugin. */
const gamePages = (): (string | undefined)[] =>
	[...readFileSync(GAME_PAGES, "utf8").matchAll(GAME_ROW)].map(([, path]) =>
		path?.replace("<you>", steamIdOfPlayer())
	);

/** What the files of the site's own menus name. */
const inMenus = (what: RegExp): (string | undefined)[] =>
	NAV_FILES.flatMap((name) => {
		const file = join(WEB_DIR, "src", "config", `${name}.ts`);
		return [...readFileSync(file, "utf8").matchAll(what)].map((m) => m[1]);
	});

/** Every page of the site's own menus and of the game's. */
function menuPages(): string[] {
	return [...new Set([...inMenus(HREF), ...gamePages()])]
		.filter((href): href is string => !!href && !href.startsWith("/admin"))
		.sort();
}

let context: BrowserContext;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mkdirSync(SHOTS, { recursive: true });
	const said = inDatabase("make an in-game link", SIGN_IN, { KEY: PLAYER });
	const link = LINK.exec(said)?.[1];
	if (!link) {
		throw new Error(`no link: ${said}`);
	}
	context = await browser.newContext({
		baseURL: BASE_URL,
		viewport: PANELS["1080p"],
	});
	const page = await context.newPage();
	await page.goto(link);
	await expect(page).toHaveURL("/plus");
	await page.close();
});

test.afterAll(() => context?.close());

const newPage = async (): Promise<Page> => {
	const page = await context.newPage();
	await routeDemoCdn(page);
	return page;
};

/** The page's text once its reads have settled, and `line` is there if given. */
async function settledText(page: Page, line?: string): Promise<string> {
	await page.waitForLoadState("load");
	// Live pages keep a stream open, so this may never come: enough is enough.
	await page
		.waitForLoadState("networkidle", { timeout: 4000 })
		.catch(() => undefined);
	if (line) {
		// A refused read can be drawn a moment after the network went quiet.
		await page
			.getByText(line)
			.first()
			.waitFor({ timeout: 10_000 })
			.catch(() => undefined);
	}
	return page.locator("body").innerText();
}

/** A seeded account can have gift dialogs waiting over the page. */
async function closeGifts(page: Page) {
	const gift = page
		.getByRole("dialog")
		.getByRole("button", { name: GIFT_BUTTON });
	for (let left = 5; left > 0 && (await gift.isVisible()); left -= 1) {
		await gift.click();
		await page.waitForTimeout(400);
	}
}

const send = async (method: string, path: string, data: unknown = {}) => {
	const res = await context.request.fetch(path, {
		data: JSON.stringify(data),
		headers: {
			"content-type": "application/json",
			"idempotency-key": randomUUID(),
			origin: BASE_URL,
		},
		method,
	});
	const body = (await res.json().catch(() => null)) as {
		error?: { code?: string };
	} | null;
	return { code: body?.error?.code ?? "", status: res.status() };
};

test("the game's link signs the player in, as a player", async () => {
	const res = await context.request.get("/api/core/me");
	expect(res.status()).toBe(200);
	const me = (await res.json()) as {
		inGame?: boolean;
		plus?: boolean;
		profile: { steamId: string };
	};
	expect(me.profile.steamId).toBe(steamIdOfPlayer());
	expect(me).toMatchObject({ inGame: true, plus: true });
});

test("the panel is in low performance mode, without snow (#1852)", async () => {
	const page = await context.newPage();
	await page.goto("/calendar");
	await expect(page.locator("html")).toHaveAttribute("data-lite", "");
	await page.close();
});

test("every menu page loads in game", async () => {
	test.setTimeout(20 * 60_000);
	const queue = menuPages();
	const fromGame = new Set(gamePages());
	const switched = new Set(inMenus(SWITCHED));
	expect(fromGame.size).toBeGreaterThan(28);
	expect(queue.length).toBeGreaterThan(80);
	const wrong: string[] = [];
	const limited: string[] = [];

	const visit = async (page: Page, href: string) => {
		const refused: string[] = [];
		const listen = (res: Response) => {
			const { pathname } = new URL(res.url());
			const expected = pathname === NO_STEAM_HERE && res.status() === 503;
			if (res.url().startsWith(BASE_URL) && res.status() >= 500 && !expected) {
				wrong.push(`${href}: ${res.status()} ${pathname}`);
			}
			if (pathname.startsWith("/api/") && res.status() === 403) {
				refused.push(`${res.request().method()} ${pathname}`);
			}
		};
		page.on("response", listen);
		try {
			const res = await page.goto(href, { waitUntil: "domcontentloaded" });
			if (res?.status() === 404 && switched.has(href)) {
				return;
			}
			const needsSteam = NEEDS_STEAM.includes(href);
			const text = await settledText(page, needsSteam ? LINE : undefined);
			if (!res || res.status() >= 400) {
				wrong.push(`${href}: answered ${res?.status()}`);
			}
			if (text.includes(OLD_LINE) || BROKEN.test(text)) {
				wrong.push(`${href}: shows an error box`);
			}
			const { pathname } = new URL(page.url());
			if (fromGame.has(href) && pathname !== href.split("?")[0]) {
				wrong.push(`${href}: goes on to ${pathname}`);
			}
			const asks = text.includes(LINE);
			if (asks || refused.length > 0) {
				limited.push(`${href} (${asks ? "asks" : "silent"}) ${refused}`);
			}
			if (asks !== needsSteam) {
				wrong.push(
					`${href}: ${asks ? "asks" : "does not ask"} for Steam ${refused}`
				);
			}
		} catch (error) {
			wrong.push(`${href}: ${(error as Error).message.split("\n")[0]}`);
		} finally {
			page.off("response", listen);
		}
	};
	const walk = async () => {
		const page = await newPage();
		for (let href = queue.shift(); href; href = queue.shift()) {
			await visit(page, href);
		}
		await page.close();
	};
	await Promise.all([walk(), walk(), walk()]);
	console.log(`Asks for Steam or refused a read:\n  ${limited.join("\n  ")}`);
	expect(wrong.sort()).toEqual([]);
});

test("screenshots at the size of the game's browser", async () => {
	test.setTimeout(240_000);
	const page = await newPage();
	const pages = {
		achievements: `/u/${steamIdOfPlayer()}/achievements`,
		advent: "/advent",
		bank: "/bank",
		calendar: "/calendar",
		contracts: "/contracts",
		crafting: "/blueprints",
		dailies: "/dailies",
		drops: "/drops",
		guilds: "/guilds",
		inventory: "/inventory",
		"needs-steam": "/settings/sessions",
		referrals: "/referrals",
		"secret-santa": "/secret-santa",
		shop: "/shop",
		supply: "/supply",
		"titan-plus": "/plus",
		workshop: "/workshop",
		worldmap: "/worldmap",
	};
	for (const [name, href] of Object.entries(pages)) {
		for (const [panel, size] of Object.entries(PANELS)) {
			await page.setViewportSize(size);
			await page.goto(href);
			await settledText(page);
			await closeGifts(page);
			await page.screenshot({
				animations: "disabled",
				path: join(SHOTS, `${name}-${panel}.png`),
			});
		}
	}
	await page.close();
});

test("Titan+ shows the subscriber's own status", async () => {
	const page = await newPage();
	await page.goto("/plus");
	await expect(
		page.getByRole("button", { name: "Personalize" }).first()
	).toBeVisible();
	await expect(page.getByText("Not subscribed")).toHaveCount(0);
	await page.close();
});

test("an everyday action works in game", async () => {
	const res = await context.request.get("/api/servers");
	const { servers } = (await res.json()) as { servers: { serverId: string }[] };
	const path = `/api/servers/${servers[0]?.serverId}/favorite`;
	expect(await send("PUT", path, { favorited: true })).toEqual({
		code: "",
		status: 200,
	});
	expect((await send("PUT", path, { favorited: false })).status).toBe(200);
});

test("every other action is refused for want of the Steam sign-in", async () => {
	test.setTimeout(180_000);
	const letThrough: string[] = [];
	for (const entry of [...WRITES_NEED_STEAM, ...WRITES_UNDECIDED]) {
		const [method = "", route = ""] = entry.split(" ");
		const { code, status } = await send(method, route.replace(PARAM, SOME_ID));
		if (status !== 403 || code !== "SCOPE") {
			letThrough.push(`${entry}: ${status} ${code}`);
		}
	}
	const staff = await context.request.get("/api/admin/users");
	expect(staff.ok()).toBe(false);
	expect(letThrough).toEqual([]);
});

test("Continue with Steam goes to Steam and comes back to the page", async () => {
	const page = await newPage();
	await page.goto("/settings/sessions");
	const button = page.getByRole("link", { name: "Continue with Steam" });
	await expect(button).toHaveCount(1);
	const href = (await button.getAttribute("href")) ?? "";
	expect(new URL(href, BASE_URL).searchParams.get("callbackURL")).toContain(
		"/settings/sessions"
	);
	const res = await context.request.get(href, { maxRedirects: 0 });
	expect(res.status()).toBe(302);
	expect(res.headers().location).toContain(STEAM);
	await page.close();
});
