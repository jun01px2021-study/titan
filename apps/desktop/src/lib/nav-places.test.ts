/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { NavLayout } from "@hype/contracts/nav-layout";
import {
	isDefaultPlaces,
	movePlace,
	placeIn,
} from "@hype/contracts/nav-places";

import {
	hideItem,
	NAV_RULES,
	type NavPlace,
	navPlaces,
	stepItem,
} from "./nav-places";

const STEAM_ID = "76561198000000001";
const ME = { steamId: STEAM_ID };
const MENU = ["menu.account", "menu.profile", "menu.settings"];
const SEVEN = ["home", "chat", "feed", "downloads", "huds", "custom", "studio"];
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

/** The ids under a main row; undefined when it has none to show. */
const under = (layout: NavLayout | null, id: string) =>
	navPlaces(layout, "home", ME)
		.rows("main")
		.find((item) => item.id === id)
		?.children?.map((page) => page.id);
const move = (
	layout: NavLayout | null,
	id: string,
	after: string | null,
	place: string
) => movePlace(layout, NAV_RULES, { after, id, now: NOW, place });

describe("sidebars saved before the seven rows (#1672)", () => {
	test("the removed rows are gone, the order and the hidden rows stay", () => {
		const layout = saved(
			["market", "downloads", "community", "chat", "home", "supply", "feed"],
			["feed", "community"]
		);
		// HUDs, Installations and Studio were not in that save: they follow the
		// row before them in the new list.
		expect(ids(layout)).toEqual([
			"downloads",
			"huds",
			"custom",
			"studio",
			"chat",
			"home",
		]);
		// The Customise mode lists the hidden ones too, and nothing else.
		const place: NavPlace = "main";
		expect(navPlaces(layout, "home", ME).places[place]?.all).toHaveLength(7);
	});

	test("Studio is a main row for a player who moved or hid it in the account menu", () => {
		const layout: NavLayout = {
			...saved(["home", "community", "chat"]),
			sections: [
				{ hidden: [], id: "main", order: ["home", "community", "chat"] },
				{
					hidden: ["menu.studio"],
					id: "menu",
					order: ["menu.studio", "menu.account", "menu.settings"],
				},
			],
		};
		expect(ids(layout)).toEqual(SEVEN);
		expect(ids(layout, "menu")).toEqual(MENU);
	});

	test("a row put under a removed one is a main row again", () => {
		const layout: NavLayout = {
			...saved([]),
			sections: [
				{ hidden: [], id: "main", order: ["home", "community", "chat"] },
				{ hidden: [], id: "in.community", order: ["stats", "feed"] },
			],
		};
		expect(ids(layout)).toEqual(SEVEN);
	});

	test("a removed row that was put under one of the seven leaves no arrow", () => {
		const layout: NavLayout = {
			...saved([]),
			sections: [{ hidden: [], id: "in.chat", order: ["market"] }],
		};
		expect(under(layout, "chat")).toBeUndefined();
	});
});

describe("the sidebar and the account menu (#849)", () => {
	test("Settings moves into the sidebar and back", () => {
		const there = movePlace(null, NAV_RULES, {
			after: "home",
			id: "menu.settings",
			now: NOW,
			place: "main",
		});
		expect(ids(there).slice(0, 3)).toEqual(["home", "menu.settings", "chat"]);
		expect(ids(there, "menu")).toEqual(MENU.slice(0, -1));
		const back = movePlace(there, NAV_RULES, {
			after: "menu.profile",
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

	test("Settings and the open page can't be hidden", () => {
		const at = navPlaces(null, "chat", ME);
		expect(hideItem(null, at, "chat", true, NOW)).toBeNull();
		expect(hideItem(null, at, "menu.settings", true, NOW)).toBeNull();
		const hidden = hideItem(null, at, "studio", true, NOW);
		expect(ids(hidden)).not.toContain("studio");
		// Any page of the Studio counts as the open one.
		expect(ids(hidden, "main", "site/studio/hud")).toContain("studio");
	});

	test("Profile is there with a linked Steam account only", () => {
		const menu = (steamId?: string) =>
			navPlaces(null, "home", { steamId })
				.rows("menu")
				.map((item) => item.id);
		expect(menu(STEAM_ID)).toEqual(MENU);
		expect(menu()).toEqual(MENU.filter((id) => id !== "menu.profile"));
	});

	test("signed out, all seven rows show", () => {
		const out = navPlaces(null, "home", {}).rows("main");
		expect(out.map((item) => item.id)).toEqual(SEVEN);
	});

	test("a main row goes under another one, is hidden there and comes out again", () => {
		const one = move(null, "huds", null, placeIn("downloads"));
		const two = move(one, "custom", "huds", placeIn("downloads"));
		expect(under(two, "downloads")).toEqual(["huds", "custom"]);
		expect(ids(two)).toEqual(["home", "chat", "feed", "downloads", "studio"]);

		const at = navPlaces(two, "home", ME);
		const hidden = hideItem(two, at, "huds", true, NOW);
		expect(under(hidden, "downloads")).toEqual(["custom"]);

		const out = move(two, "custom", "home", "main");
		expect(ids(out).slice(0, 2)).toEqual(["home", "custom"]);
		expect(under(out, "downloads")).toEqual(["huds"]);
	});

	test("a main row takes the rows under it along", () => {
		const one = move(null, "huds", null, placeIn("downloads"));
		const two = move(one, "downloads", null, placeIn("feed"));
		expect(under(two, "feed")).toEqual(["downloads", "huds"]);
		expect(ids(two)).toEqual(["home", "chat", "feed", "custom", "studio"]);
	});

	test("the open page keeps the row it is under on show", () => {
		const layout = move(null, "studio", null, placeIn("custom"));
		const at = navPlaces(layout, "site/studio/hud", ME);
		expect(at.locked.has("custom")).toBe(true);
		expect(hideItem(layout, at, "custom", true, NOW)).toBe(layout);
	});

	test("Move up and Move down step past hidden rows and stop at the ends", () => {
		const layout = saved([], ["chat"]);
		const at = (l: NavLayout | null) => navPlaces(l, "home", ME);
		const down = stepItem(layout, at(layout), "home", 1, NOW);
		expect(ids(down).slice(0, 2)).toEqual(["feed", "home"]);
		const up = stepItem(down, at(down), "home", -1, NOW);
		expect(ids(up).slice(0, 2)).toEqual(["home", "feed"]);
		expect(stepItem(layout, at(layout), "home", -1, NOW)).toBe(layout);
		expect(stepItem(layout, at(layout), "studio", 1, NOW)).toBe(layout);
	});
});
