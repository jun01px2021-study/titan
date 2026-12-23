/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { NavLayout } from "@hype/contracts/nav-layout";
import {
	isDefaultPlaces,
	movePlace,
	placeIn,
} from "@hype/contracts/nav-places";

import { parseNavLayout } from "./nav-layout";
import { hideItem, NAV_RULES, navPlaces, stepItem } from "./nav-places";

const STEAM_ID = "76561198000000001";
const ME = { signedIn: true, steamId: STEAM_ID };
const MENU = ["menu.account", "menu.profile", "menu.studio", "menu.settings"];
const NOW = new Date("2026-12-23T10:00:00.000Z");

const saved = (order: string[], hidden: string[] = []): NavLayout => ({
	sections: [{ hidden, id: "main", order }],
	updatedAt: "2026-12-01T00:00:00.000Z",
	version: 1,
});
const ids = (
	layout: NavLayout | null,
	place: "main" | "menu" = "main",
	current = "home"
) =>
	navPlaces(layout, current, ME)
		.rows(place)
		.map((item) => item.id);

describe("the sidebar and the account menu (#849)", () => {
	test("Settings moves into the sidebar and back", () => {
		const there = movePlace(null, NAV_RULES, {
			after: "home",
			id: "menu.settings",
			now: NOW,
			place: "main",
		});
		expect(ids(there).slice(0, 3)).toEqual([
			"home",
			"menu.settings",
			"community",
		]);
		expect(ids(there, "menu")).toEqual(MENU.slice(0, -1));
		const back = movePlace(there, NAV_RULES, {
			after: "menu.studio",
			id: "menu.settings",
			now: NOW,
			place: "menu",
		});
		expect(isDefaultPlaces(back, NAV_RULES)).toBe(true);
		expect(ids(back, "menu")).toEqual(MENU);
	});

	test("a sidebar saved when Account and Settings had rows there keeps them in the account menu", () => {
		const old = saved([
			"servers",
			"downloads",
			"home",
			"chat",
			"account",
			"settings",
		]);
		expect(ids(old, "menu")).toEqual(MENU);
		expect(ids(old)).not.toContain("menu.settings");
		// Servers is in the PLAY button's menu since (#1505).
		expect(ids(old)[0]).toBe("downloads");
	});

	test("the order and the hidden items a player saved stay", () => {
		const layout = saved(["downloads", "chat", "home", "feed"], ["feed"]);
		const shown = ids(layout);
		expect(shown.indexOf("downloads")).toBeLessThan(shown.indexOf("chat"));
		expect(shown.indexOf("chat")).toBeLessThan(shown.indexOf("home"));
		expect(shown).toContain("market");
		expect(shown).not.toContain("feed");
		// HUDs, which this save never had, follows Downloads.
		expect(shown.slice(0, 2)).toEqual(["downloads", "huds"]);
	});

	test("Settings and the open page can't be hidden", () => {
		const at = navPlaces(null, "chat", ME);
		expect(hideItem(null, at, "chat", true, NOW)).toBeNull();
		expect(hideItem(null, at, "menu.settings", true, NOW)).toBeNull();
		const hidden = hideItem(null, at, "menu.studio", true, NOW);
		expect(ids(hidden, "menu")).not.toContain("menu.studio");
		// Any page of the Studio counts as the open one.
		expect(ids(hidden, "menu", "site/studio/hud")).toContain("menu.studio");
	});

	test("Profile is there with a linked Steam account only", () => {
		const menu = (steamId?: string) =>
			navPlaces(null, "home", { signedIn: true, steamId })
				.rows("menu")
				.map((item) => item.id);
		expect(menu(STEAM_ID)).toEqual(MENU);
		expect(menu()).toEqual(MENU.filter((id) => id !== "menu.profile"));
	});

	test("signed out, the player's own pages are left out", () => {
		const out = navPlaces(null, "home", { signedIn: false });
		const shown = out.rows("main");
		for (const id of ["inventory", "loadout", "bank"]) {
			expect(shown.map((item) => item.id)).not.toContain(id);
		}
		const pages = (id: string) =>
			shown.find((item) => item.id === id)?.children?.map((page) => page.id);
		expect(pages("shop")).toEqual(["items", "supply-store", "gifts"]);
		// Both its pages need an account: no arrow on the row.
		expect(pages("outpost")).toBeUndefined();
	});

	test("a subitem is hidden, moves to another item and becomes a main item", () => {
		const under = (layout: NavLayout | null, id: string) =>
			navPlaces(layout, "home", ME)
				.rows("main")
				.find((item) => item.id === id)
				?.children?.map((page) => page.id);
		const at = navPlaces(null, "home", ME);
		const hidden = hideItem(null, at, "orders", true, NOW);
		expect(under(hidden, "bank")).toEqual(["ledger"]);

		const there = movePlace(null, NAV_RULES, {
			after: null,
			id: "orders",
			now: NOW,
			place: placeIn("market"),
		});
		expect(under(there, "bank")).toEqual(["ledger"]);
		expect(under(there, "market")).toEqual(["orders"]);

		const out = movePlace(there, NAV_RULES, {
			after: "home",
			id: "orders",
			now: NOW,
			place: "main",
		});
		expect(ids(out).slice(0, 3)).toEqual(["home", "orders", "community"]);
		expect(under(out, "market")).toBeUndefined();
	});

	test("a main item goes under another with its subitems", () => {
		const layout = movePlace(null, NAV_RULES, {
			after: "loadout",
			id: "bank",
			now: NOW,
			place: "main",
		});
		expect(isDefaultPlaces(layout, NAV_RULES)).toBe(true);
		const under = movePlace(null, NAV_RULES, {
			after: "promotions",
			id: "bank",
			now: NOW,
			place: placeIn("shop"),
		});
		const shop = navPlaces(under, "home", ME)
			.rows("main")
			.find((item) => item.id === "shop");
		expect(shop?.children?.map((page) => page.id).slice(-3)).toEqual([
			"bank",
			"orders",
			"ledger",
		]);
		expect(ids(under)).not.toContain("bank");
	});

	test("the open page keeps the item it is under on show", () => {
		const at = navPlaces(null, "site/bank/history", ME);
		expect(at.locked.has("bank")).toBe(true);
		expect(hideItem(null, at, "bank", true, NOW)).toBeNull();
	});

	test("a sidebar saved with the Supply Store as a main row gets it under the Shop", () => {
		const order = ["home", "community", "chat", "market", "supply", "feed"];
		const shop = (layout: NavLayout | null) =>
			navPlaces(layout, "home", ME)
				.rows("main")
				.find((item) => item.id === "shop")
				?.children?.map((page) => page.id);
		expect(shop(parseNavLayout(saved(order)))).toContain("supply-store");
		expect(shop(parseNavLayout(saved(order, ["supply"])))).not.toContain(
			"supply-store"
		);
		expect(ids(parseNavLayout(saved(order))).slice(3, 9)).toEqual([
			"market",
			"outpost",
			"inventory",
			"loadout",
			"bank",
			"shop",
		]);
	});

	test("Move up and Move down step past hidden rows and stop at the ends", () => {
		const layout = saved([], ["community"]);
		const at = (l: NavLayout | null) => navPlaces(l, "home", ME);
		const down = stepItem(layout, at(layout), "home", 1, NOW);
		expect(ids(down).slice(0, 2)).toEqual(["chat", "home"]);
		const up = stepItem(down, at(down), "home", -1, NOW);
		expect(ids(up).slice(0, 2)).toEqual(["home", "chat"]);
		expect(stepItem(layout, at(layout), "home", -1, NOW)).toBe(layout);
		expect(stepItem(layout, at(layout), "custom", 1, NOW)).toBe(layout);
	});
});
