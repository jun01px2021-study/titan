// `!drops` (titantf/titan#1954): the newest finds, the filters of the website,
// your own finds and one find, with private players never named.
//
// Run: bun test src/services/game/player-menus/drops.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { ProfileModel, StoreItemModel, UserModel } from "@hype/db";
import { PlayerMenuScreen } from "@hype/game-contract";

import type { App } from "../../../app";
import { invalidateStoreCatalog } from "../../inventory/catalog-cache";
import { clearDropsCache, listDrops } from "../../inventory/drops-views";
import type { ItemCause } from "../../inventory/item-history";
import { grantItems } from "../../inventory/items";
import {
	A,
	B,
	getJson,
	resetPlayersChat,
	setupPlayersChat,
} from "../players-chat/testing";
import { createSimServer, type SimServer } from "../testing/sim";

const NOBODY = "0".repeat(24);
/** The three rows of the first page, then the two filters. */
const FIRST_ROWS = 5;
const FILTER_ROWS = 2;
const ITEM_PAGE = /^\/item\/\d+$/;
const SANTA_GIFT = /How: gifted by .+ for Secret Santa/;

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	clearDropsCache();
	sim = await createSimServer(app);
	sim.connect(A);
	sim.connect(B);
	await sim.flush();
});

async function ownerOf(steamId: string) {
	const profile = await ProfileModel.findOne({ steamId }).lean();
	if (!profile?.userId) {
		throw new Error(`no profile for ${steamId}`);
	}
	return { steamId, userId: profile.userId };
}

async function makeItem(name: string, quality: string) {
	const { _id } = await StoreItemModel.create({
		name,
		price: 100,
		quality,
		type: "Miscellaneous",
	});
	invalidateStoreCatalog();
	return _id;
}

interface Find {
	cause?: ItemCause;
	quality?: string;
	quantity?: number;
	steamId?: string;
}

/** One find as the item gateway writes it; returns the id of its row. */
async function find(name: string, more: Find = {}): Promise<string> {
	const { quality = "Epic", quantity = 1, steamId = B } = more;
	const { cause = { origin: "drop" } } = more;
	const item = await makeItem(name, quality);
	await grantItems(await ownerOf(steamId), item, quantity, undefined, {
		cause,
	});
	const { items } = await listDrops({ quality: "Common" }, { limit: 1 });
	return items[0]?.id ?? "";
}

const pathOf = (page: string) =>
	`/players/${A}/menus/drops?page=${encodeURIComponent(page)}`;

async function read(page = ""): Promise<PlayerMenuScreen> {
	const { body, status } = await getJson(sim, pathOf(page));
	expect(status).toBe(200);
	return PlayerMenuScreen.parse(body);
}

const statusOf = async (page: string, server = sim) =>
	(await getJson(server, pathOf(page))).status;

const textsOf = ({ rows }: PlayerMenuScreen, from = 0) =>
	rows.slice(from).map(({ text }) => text);

/** The finds of a list and of the page behind its last row. */
async function bothPages(page: string, skip: number): Promise<string[]> {
	const first = await read(page);
	const older = first.rows.at(-1);
	expect(older?.text).toBe("Older");
	const second = await read(older?.id);
	return [...first.rows.slice(skip, -1), ...second.rows.slice(skip)].map(
		({ id }) => id
	);
}

const setPrivate = (steamId: string, setting: string) =>
	ProfileModel.updateOne(
		{ steamId },
		{ $set: { [`settings.${setting}`]: true } }
	);

describe("the lists", () => {
	test("the first page: rare finds and unboxes, the newest first", async () => {
		const hat = await find("Red Hat");
		await find("Grey Hat", { quality: "Common" });
		await find("Old Hat", { cause: { origin: "chest" }, quality: "Common" });
		await find("Blue Hat", { quality: "Rare", quantity: 3 });
		const screen = await read();
		expect(screen).toMatchObject({ site: "/drops", title: "Recent drops" });
		expect(screen.text).toStartWith("6 items found today (UTC).");
		expect(textsOf(screen)).toEqual([
			"Your finds",
			"Best of the last 24 hours",
			"Luckiest servers",
			"Kind: All",
			"Quality: Rare finds",
			"3x Rare Blue Hat",
			"Common Old Hat",
			"Epic Red Hat",
		]);
		expect(screen.rows.at(-1)?.id).toBe(`d:${hat}`);
	});

	test("nothing found yet", async () => {
		expect((await read()).rows).toHaveLength(FIRST_ROWS);
		expect((await read("l:gift:notable")).text).toBe("Nothing here yet.");
		expect((await read("best")).text).toBe(
			"No rare finds in the last 24 hours."
		);
		expect((await read("servers")).rows).toEqual([]);
	});

	test("the filters keep each other, as on the website", async () => {
		await find("Red Hat");
		await find("Grey Hat", { quality: "Common" });
		await find("Old Hat", { cause: { origin: "chest" }, quality: "Common" });
		const kinds = await read("k:all:Common");
		expect(textsOf(kinds)).toEqual([
			"All",
			"Drops",
			"Unboxes",
			"Crafts",
			"Rewards",
			"Gifts",
		]);
		expect(kinds.rows[1]?.id).toBe("l:drop:Common");
		const drops = await read("l:drop:Common");
		expect(drops.site).toBe("/drops?how=drop&quality=Common");
		expect(drops.title).toBe("Recent drops -> Drops");
		expect(textsOf(drops)).toEqual([
			"Kind: Drops",
			"Quality: All",
			"Common Grey Hat",
			"Epic Red Hat",
		]);
		const qualities = await read("q:drop:Common");
		expect(textsOf(qualities).slice(0, 3)).toEqual([
			"Rare finds",
			"All",
			"Uncommon and better",
		]);
		expect(qualities.rows[2]?.id).toBe("l:drop:Uncommon");
		expect(textsOf(await read("l:drop:Uncommon"), FILTER_ROWS)).toEqual([
			"Epic Red Hat",
		]);
	});

	test("older rows are behind the last one, each row once", async () => {
		const item = await makeItem("Red Hat", "Epic");
		const owner = await ownerOf(A);
		for (let at = 0; at < 35; at += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one after the other
			await grantItems(owner, item, 1, undefined, {
				cause: { news: false, origin: "drop" },
			});
		}
		const all = await bothPages("l:all:notable", FILTER_ROWS);
		expect(all).toHaveLength(35);
		expect(new Set(all).size).toBe(35);
		// Every find here is A's own.
		expect(await bothPages("mine", 0)).toEqual(all);
	});

	test("your finds: every quality, and only yours", async () => {
		await find("Red Hat");
		await find("Grey Hat", { quality: "Common", steamId: A });
		expect(textsOf(await read("mine"))).toEqual(["Common Grey Hat"]);
		await setPrivate(A, "privateInventory");
		const hidden = await read("mine");
		expect(hidden.rows).toEqual([]);
		expect(hidden.text).toStartWith("Your profile or inventory is private");
	});

	test("the best of the day and the luckiest servers", async () => {
		const server = { id: sim.serverId, map: "pl_upward", name: "Payload #1" };
		const cause: ItemCause = { origin: "drop", server };
		await find("Red Hat", { cause });
		await find("Gold Hat", { quality: "Legendary" });
		await find("Grey Hat", { cause, quality: "Common" });
		clearDropsCache();
		const best = await read("best");
		expect(textsOf(best)).toEqual(["Legendary Gold Hat", "Epic Red Hat"]);
		expect(best.text).toContain(
			"Found today (UTC): 1 Legendary, 1 Epic, 1 Common."
		);
		expect(textsOf(await read("servers"))).toEqual(["1 of 2: Payload #1"]);
	});
});

describe("one find", () => {
	test("who, how and where; its serial opens on the website", async () => {
		const server = { id: sim.serverId, map: "pl_upward", name: "Payload #1" };
		const id = await find("Red Hat", { cause: { origin: "drop", server } });
		await find("Blue Hat");
		const { site, text } = await read(`d:${id}`);
		expect(text).toStartWith("Epic Red Hat");
		expect(text).toContain("Player: Player 0102");
		expect(text).toContain("How: dropped on Payload #1 (pl_upward)");
		expect(text).toContain(" ago");
		expect(site).toMatch(ITEM_PAGE);
	});

	test("rewards and crafts say what they were for", async () => {
		const reward = await find("Red Hat", {
			cause: { activity: "battlepass", origin: "reward" },
		});
		expect((await read(`d:${reward}`)).text).toContain(
			"How: battle pass reward"
		);
		const craft = await find("Blue Hat", {
			cause: { activity: "card-set", origin: "craft" },
			quantity: 2,
		});
		const { site, text } = await read(`d:${craft}`);
		expect(text).toStartWith("2x Epic Blue Hat");
		expect(text).toContain("How: crafted from a card set");
		expect(site).toBe("/drops");
	});

	test("a gift names the giver, until the giver is private", async () => {
		const { userId } = await ownerOf(A);
		const id = await find("Red Hat", {
			cause: { actorId: userId, giftVia: "secret-santa", origin: "gift" },
		});
		expect((await read(`d:${id}`)).text).toMatch(SANTA_GIFT);
		await setPrivate(A, "privateProfile");
		expect(await statusOf(`d:${id}`)).toBe(404);
		expect((await read()).rows).toHaveLength(FIRST_ROWS);
	});

	test("a private player is not named, a banned one is not listed", async () => {
		const id = await find("Red Hat");
		await setPrivate(B, "privateProfile");
		const { text } = await read(`d:${id}`);
		expect(text).toContain("Player: A private player");
		expect(text).not.toContain("Player 0102");
		await UserModel.updateOne({ steamId: B }, { $set: { banned: true } });
		clearDropsCache();
		expect(await statusOf(`d:${id}`)).toBe(404);
		expect((await read()).rows).toHaveLength(FIRST_ROWS);
	});
});

test("pages that do not exist are 404", async () => {
	await find("Red Hat");
	const pages = [
		"x",
		`d:${NOBODY}`,
		"l:all:Purple",
		"l:stolen:notable",
		"l:all:notable:1",
	];
	expect(await Promise.all(pages.map((page) => statusOf(page)))).toEqual(
		pages.map(() => 404)
	);
});

test("it only reads, and only for a player on the server", async () => {
	const answer = await sim.request("POST", "/player-menu", {
		action: "best",
		key: crypto.randomUUID(),
		menu: "drops",
		page: "",
		steamId: A,
	});
	expect(answer.status).toBe(404);
	expect(await statusOf("", await createSimServer(app))).toBe(403);
});
