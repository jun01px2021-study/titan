// Fewer clicks (#2030): what a signed-in player does most takes the presses
// the page promises, on a desktop and on a phone. Every press is counted, and
// each one is made once: a button that needs a second press fails the walk.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { clearRewards, runId, type Session } from "../flows/helpers";
import { DESKTOP, PHONE, shoot } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter, giveCoins } from "./kit";

test.describe.configure({ mode: "default" });

const CHEST = "Supply Chest";
const PACK = "EXP Pack (Small)";
const BELL = /^Notifications/;
const CHAT = /\/messages\/\d{17}$/;
const CLAIM_ALL = /^Claim all \d+$/;
const FOUND = /^found=(.*)$/m;
const FLIP = /^Join coinflip #/;
const JOIN = /^Join /;
const SEND = /^Send for/;

/** One copy of each item for the player; says the id of each in the shop. */
const GIVE_ITEMS = `
	const { grantItems } = await import("./src/services/inventory/items");
	const ids = [];
	for (const name of process.env.NAMES.split("|")) {
		const item = await db.StoreItemModel.findOne({ name }).lean();
		await grantItems(
			{ steamId: user.steamId, userId: String(user._id) },
			String(item._id),
			1,
			undefined,
			{ cause: { origin: "unknown" } }
		);
		ids.push(String(item._id));
	}
	console.log("found=" + ids.join("|"));
`;

/** One new copy the player has not seen: the site tells them about it. */
const GIVE_NEW = `
	const { grantItems } = await import("./src/services/inventory/items");
	const { itemRefs, recordFound } = await import(
		"./src/services/inventory/found"
	);
	const item = await db.StoreItemModel.findOne({ name: process.env.NAME }).lean();
	const owner = { steamId: user.steamId, userId: String(user._id) };
	const ids = await grantItems(owner, String(item._id), 1, undefined, {
		cause: { origin: "unknown" },
	});
	await recordFound({
		method: "reward",
		recipients: [{ ...owner, refs: itemRefs(ids, item._id) }],
	});
`;

/** The visit and the first weekly reward wait for a press. */
const REWARDS_READY = `
	// The demo catalogue has no fragment, which is part of the reward.
	await db.StoreItemModel.updateOne(
		{ legacyId: 3473 },
		{
			$setOnInsert: {
				image: "images/items/misc/supplydrop.png",
				name: "Supply Drop Fragment",
				quality: "Legendary",
				type: "Miscellaneous",
			},
		},
		{ upsert: true }
	);
	await db.ProfileModel.updateOne(
		{ userId: user._id },
		{ $set: { weekly: {} }, $unset: { "daily.visit": 1 } }
	);
	await db.GamePlaytimeDayModel.updateOne(
		{ day: new Date().toISOString().slice(0, 10), steamId: user.steamId },
		{
			$set: {
				expiresAt: new Date(Date.now() + 86_400_000),
				red: 39_600,
				total: 39_600,
			},
		},
		{ upsert: true }
	);
`;

/** An event of someone else that starts tomorrow. */
const COMING_EVENT = `
	const host = await db.UserModel.findOne({
		steamId: demoSteamId(
			DEMO_PEOPLE.findIndex((p) => p.key === process.env.HOST)
		),
	});
	await db.EventModel.create({
		canRegister: true,
		description: "Six players, one tour, no hurry.",
		endAt: new Date(Date.now() + 26 * 3_600_000),
		hostId: host._id,
		hostSteamId: host.steamId,
		startAt: new Date(Date.now() + 24 * 3_600_000),
		title: process.env.TITLE,
	});
`;

/** A player without a guild asks to join the one the player owns. */
const ASK_TO_JOIN = `
	const { joinGuild } = await import("./src/services/guilds/membership");
	const taken = [
		...(await db.GuildMemberModel.distinct("userId")),
		...(await db.GuildPendingModel.distinct("userId")),
	];
	const asker = await db.UserModel.findOne({
		_id: { $nin: taken },
		steamId: { $in: DEMO_PEOPLE.map((_, index) => demoSteamId(index)) },
	});
	await joinGuild(
		{ id: String(asker._id), name: asker.name, steamId: asker.steamId },
		"OWL"
	);
	console.log("found=" + asker.name);
`;

/** The page of the player's newest copy, and gems for a present. */
const NEWEST_COPY = `
	const { credit } = await import("@hype/db/lib/wallet");
	await credit(user._id, "gems", 5000, {
		reason: "seed.demo",
		ref: { type: "Seed" },
	});
	const copy = await db.InventoryItemModel.findOne({
		serial: { $exists: true },
		userId: user._id,
	})
		.sort({ _id: -1 })
		.lean();
	const friend = await db.UserModel.findOne({
		steamId: demoSteamId(
			DEMO_PEOPLE.findIndex((p) => p.key === process.env.FRIEND)
		),
	}).lean();
	console.log("found=" + [copy.serial, friend.steamId, friend.name].join("|"));
`;

const said = (out: string) => FOUND.exec(out)?.[1] ?? "";

/** Presses once and counts it; the page has to be ready for it. */
class Presses {
	count = 0;
	readonly page: Page;

	constructor(page: Page) {
		this.page = page;
	}

	async open(path: string): Promise<void> {
		await this.page.goto(path);
		await this.page
			.waitForLoadState("networkidle", { timeout: 10_000 })
			.catch(() => undefined);
		this.count = 0;
	}

	/** Only a desktop has the side menu: it unfolds under the mouse. */
	async bell(): Promise<void> {
		if ((this.page.viewportSize()?.width ?? 0) >= DESKTOP.width) {
			await this.page.mouse.move(40, 400);
		}
		await this.on(
			this.page
				.getByRole("button", { name: BELL })
				.filter({ visible: true })
				.first()
		);
	}

	async on(button: Locator): Promise<void> {
		await expect(button).toBeVisible(SLOW);
		await expect(button).toBeEnabled(SLOW);
		await button.click();
		this.count += 1;
	}
}

// Trails for each width: once worn, there is nothing left to press.
for (const [width, size, TRAIL, OWNED, SOLD] of [
	["desktop", DESKTOP, "Kaleidoscope Trail", "Fire Trail", "Kirby Trail"],
	["phone", PHONE, "Okami Trail", "Devil Smiley Trail", "Battlefield Trail"],
] as const) {
	const start = async (session: Session) => {
		const { page } = session;
		await page.setViewportSize(size);
		return {
			main: page.getByRole("main"),
			page,
			presses: new Presses(page),
			take: (step: string) =>
				shoot(page, `2030-${step}`, [size], { suite: "design-proof" }),
		};
	};

	test(`an item you own: one press to open, use or equip, ${width} (#2030)`, async ({
		browser,
	}) => {
		test.setTimeout(240_000);
		const player = await enter(browser, "user");
		const given = inDatabase("give items", GIVE_ITEMS, {
			KEY: ROLE_USERS.user,
			NAMES: [CHEST, PACK, TRAIL].join("|"),
		});
		const [chest, pack, trail] = said(given).split("|");
		await clearRewards(player.api);
		const { main, page, presses, take } = await start(player);
		const button = (name: string) =>
			main.getByRole("button", { exact: true, name }).first();

		await presses.open(`/items/${trail}`);
		await take("item-page");
		const worn = page.waitForResponse(
			(res) =>
				res.url().includes("/api/inventory/loadout") &&
				res.request().method() !== "GET"
		);
		await presses.on(button("Equip"));
		expect((await worn).ok()).toBe(true);
		expect(presses.count).toBe(1);
		await take("item-equipped");

		await presses.open(`/items/${pack}`);
		const used = page.waitForResponse(
			(res) => res.url().includes("/use") && res.request().method() === "POST"
		);
		await presses.on(button("Use"));
		expect((await used).ok()).toBe(true);
		expect(presses.count).toBe(1);
		await take("item-used");

		await presses.open(`/items/${chest}`);
		await presses.on(button("Open"));
		const opening = page.getByRole("dialog");
		const skip = opening.getByRole("button", { exact: true, name: "Skip" });
		await expect(skip).toBeVisible(SLOW);
		expect(presses.count).toBe(1);
		// Seen to its end: else a note about it covers the next pages.
		await skip.click();
		const done = opening.getByRole("button", { exact: true, name: "Done" });
		await expect(done).toBeVisible(SLOW);
		await take("chest-opened");
		await done.click();
		await expect(opening).toHaveCount(0);
	});

	test(`join, claim, register and answer where you see it, ${width} (#2030)`, async ({
		browser,
	}) => {
		test.setTimeout(300_000);
		const player = await enter(browser, "user");
		const KEY = ROLE_USERS.user;
		const title = `Mannhattan night ${runId()}`;
		inDatabase("make rewards ready", REWARDS_READY, { KEY });
		inDatabase("plan an event", COMING_EVENT, {
			HOST: ROLE_USERS.user2,
			KEY,
			TITLE: title,
		});
		const asker = said(inDatabase("ask to join", ASK_TO_JOIN, { KEY }));
		const { main, page, presses, take } = await start(player);

		// Messages: New message, then the player.
		await presses.open("/messages");
		await presses.on(
			page.getByRole("button", { exact: true, name: "New message" }).first()
		);
		const picker = page.getByRole("dialog", { name: "New message" });
		const first = picker
			.getByText("Friends and recently active")
			.locator("xpath=following-sibling::button[1]");
		await expect(first).toBeVisible(SLOW);
		await take("new-message");
		await presses.on(first);
		await expect(page).toHaveURL(CHAT, SLOW);
		expect(presses.count).toBe(2);

		// Dailies: everything that waits, at once.
		await presses.open("/dailies");
		const claimAll = main.getByRole("button", { name: CLAIM_ALL });
		await expect(claimAll).toBeVisible(SLOW);
		await take("dailies");
		await presses.on(claimAll);
		await expect(page.getByText("rewards claimed").first()).toBeVisible(SLOW);
		await expect(claimAll).toHaveCount(0, SLOW);
		expect(presses.count).toBe(1);
		await take("dailies-claimed");

		// Events: on the card, without opening the event.
		await presses.open("/events");
		const register = main
			.getByRole("button", { name: `Register for ${title}` })
			.first();
		await register.scrollIntoViewIfNeeded(SLOW);
		await take("event-card");
		await presses.on(register);
		await expect(register).toHaveCount(0, SLOW);
		await expect(page).toHaveURL(/\/events$/);
		expect(presses.count).toBe(1);

		// Giveaways: on the row of the list. Each width takes its own.
		await presses.open("/arcade/giveaways");
		const join = main.getByRole("button", { name: JOIN }).first();
		await expect(join).toBeInViewport(SLOW);
		await take("giveaways");
		const joined = page.waitForResponse(
			(res) => res.url().endsWith("/join") && res.request().method() === "POST"
		);
		await presses.on(join);
		expect((await joined).ok()).toBe(true);
		await expect(
			main.getByRole("button", { exact: true, name: "Entered" }).first()
		).toBeVisible(SLOW);
		expect(presses.count).toBe(1);

		// Notifications: the bell, then Accept.
		await presses.open("/");
		await presses.bell();
		const accept = page
			.getByRole("button", { exact: true, name: "Accept" })
			.first();
		await expect(accept).toBeVisible(SLOW);
		await expect(page.getByText(asker).first()).toBeVisible();
		await take("guild-request");
		const accepted = page.waitForResponse(
			(res) =>
				res.url().endsWith("/accept") && res.request().method() === "POST"
		);
		await presses.on(accept);
		expect((await accepted).ok()).toBe(true);
		expect(presses.count).toBe(2);
	});

	test(`buy it and wear it, equip from the bag, join a flip, ${width} (#2030)`, async ({
		browser,
	}) => {
		test.setTimeout(300_000);
		const player = await enter(browser, "modNew");
		const KEY = ROLE_USERS.modNew;
		inDatabase("give an item", GIVE_ITEMS, { KEY, NAMES: OWNED });
		await clearRewards(player.api);
		giveCoins("modNew");
		const { main, page, presses, take } = await start(player);
		const dialog = page.getByRole("dialog");
		const equip = dialog
			.getByRole("button", { exact: true, name: "Equip" })
			.first();
		const saved = () =>
			page.waitForResponse(
				(res) =>
					res.url().includes("/api/inventory/loadout") &&
					res.request().method() !== "GET"
			);

		// Shop: the item, Buy, and Equip on the card that shows it.
		await presses.open(`/shop?q=${encodeURIComponent(SOLD)}`);
		await presses.on(
			main.getByRole("button", { name: new RegExp(SOLD) }).first()
		);
		await presses.on(dialog.getByRole("button", { name: /^Buy/ }).first());
		expect(presses.count).toBe(2);
		await expect(page.getByText("Bought", { exact: true })).toBeVisible(SLOW);
		await expect(equip).toBeVisible(SLOW);
		await take("shop-bought");
		const worn = saved();
		await presses.on(equip);
		expect((await worn).ok()).toBe(true);
		expect(presses.count).toBe(3);

		// Inventory, newest first: the item, then Equip.
		await presses.open("/inventory/me?sort=3");
		await presses.on(
			main
				.locator("button", { has: page.getByRole("img", { name: OWNED }) })
				.first()
		);
		await expect(equip).toBeVisible(SLOW);
		await take("inventory-item");
		const changed = saved();
		await presses.on(equip);
		expect((await changed).ok()).toBe(true);
		expect(presses.count).toBe(2);

		// Coinflips: Join in the lobby, then the stake to confirm.
		await presses.open("/arcade/coinflips");
		await presses.on(
			main
				.getByRole("button", { name: FLIP })
				.or(main.getByRole("link", { name: FLIP }))
				.first()
		);
		const stake = page.getByRole("dialog", { name: FLIP });
		await expect(stake).toBeVisible(SLOW);
		await take("coinflip-join");
		await presses.on(stake.getByRole("button", { name: /Put in/ }));
		await expect(stake).toBeHidden(SLOW);
		expect(presses.count).toBe(2);
	});

	test(`a chest that just came, its own page, a present, ${width} (#2030)`, async ({
		browser,
	}) => {
		test.setTimeout(300_000);
		const player = await enter(browser, "mod");
		const KEY = ROLE_USERS.mod;
		inDatabase("give a chest", GIVE_NEW, { KEY, NAME: CHEST });
		const { main, page, presses, take } = await start(player);
		const dialog = page.getByRole("dialog");
		const open = { exact: true, name: "Open" };
		const seeIt = async () => {
			const skip = dialog.getByRole("button", { exact: true, name: "Skip" });
			await expect(skip).toBeVisible(SLOW);
			await skip.click();
			await dialog.getByRole("button", { exact: true, name: "Done" }).click();
			await expect(dialog).toHaveCount(0, SLOW);
		};

		// The window about new items comes by itself, on any page. Other walks
		// keep it closed (routeDemoCdn).
		await page.unroute("**/api/inventory/found");
		await presses.open("/");
		await expect(dialog.getByRole("button", open)).toBeVisible(SLOW);
		await take("new-chest");
		await presses.on(dialog.getByRole("button", open));
		expect(presses.count).toBe(1);
		await seeIt();

		// Later, from the bell: the notification leads to the item's own window.
		inDatabase("give one more", GIVE_NEW, { KEY, NAME: CHEST });
		await clearRewards(player.api);
		await presses.open("/");
		await presses.bell();
		await presses.on(
			page.locator('a[href*="inspect="]').filter({ visible: true }).first()
		);
		const openIt = dialog.getByRole("button", {
			exact: true,
			name: "Open chest",
		});
		await expect(openIt).toBeVisible(SLOW);
		await take("from-the-bell");
		await presses.on(openIt);
		expect(presses.count).toBe(3);
		await seeIt();

		// The page of one copy.
		const given = inDatabase("give another", GIVE_ITEMS, { KEY, NAMES: CHEST });
		expect(said(given)).not.toBe("");
		await clearRewards(player.api);
		const [serial, friend, name] = said(
			inDatabase("find it", NEWEST_COPY, { FRIEND: ROLE_USERS.user2, KEY })
		).split("|");
		await presses.open(`/item/${serial}`);
		await expect(main.getByRole("button", open).first()).toBeVisible(SLOW);
		await take("copy-page");
		await presses.on(main.getByRole("button", open).first());
		expect(presses.count).toBe(1);
		await seeIt();

		// A present from a profile: the player is filled in.
		await presses.open(`/u/${friend}`);
		await presses.on(
			page
				.getByRole("button", { exact: true, name: `More for ${name}` })
				.first()
		);
		await presses.on(page.getByText("Send a gift", { exact: true }).first());
		await expect(page).toHaveURL(/\/gifts\?to=/, SLOW);
		await presses.on(
			page
				.getByRole("region", { name: "Titan+ gifts" })
				.or(page.locator("section").filter({ hasText: "Titan+ gifts" }))
				.first()
				.locator("button")
				.last()
		);
		await expect(dialog.getByText(String(name)).first()).toBeVisible(SLOW);
		await take("gift-filled-in");
		await presses.on(dialog.getByRole("button", { name: SEND }));
		await expect(page.getByText(`On its way to ${name}`)).toBeVisible(SLOW);
		expect(presses.count).toBe(4);
	});
}
