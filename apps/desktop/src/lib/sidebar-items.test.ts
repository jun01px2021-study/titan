/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { sectionItems } from "./nav-layout";
import {
	activeNav,
	isServersPlace,
	placeOfItem,
	SERVERS_PLACE,
	SIDEBAR_ITEMS,
} from "./sidebar-items";

const MAIN = { id: "main", items: SIDEBAR_ITEMS.map((item) => item.id) };

describe("sidebar items (#742)", () => {
	test("Community, Chat and Market are main rows right after Home", () => {
		expect(SIDEBAR_ITEMS.slice(0, 4).map(placeOfItem)).toEqual([
			"home",
			"site/forum",
			"chat",
			"site/market",
		]);
	});

	test("Stats, Maps, Events and Titan's own pages sit under Community, not in the list", () => {
		const community = SIDEBAR_ITEMS.find((item) => item.id === "community");
		expect(community?.children?.map((c) => c.label)).toEqual([
			"Stats",
			"Maps",
			"Events",
			"We are Titan",
			"Sponsored servers",
			"Creator sponsorship",
		]);
		expect(community?.children?.slice(3).map(placeOfItem)).toEqual([
			"site/weare",
			"site/servers/sponsored",
			"site/sponsorship",
		]);
		const top = SIDEBAR_ITEMS.map((item) => item.id);
		for (const id of [
			"stats",
			"maps",
			"events",
			"weare",
			"sponsored",
			"sponsorship",
		]) {
			expect(top).not.toContain(id);
		}
	});

	test("the Supply Store (#939) is a main row right after Market", () => {
		expect(SIDEBAR_ITEMS.slice(3, 5).map(placeOfItem)).toEqual([
			"site/market",
			"site/supply",
		]);
	});

	test("Chat is not a page under Community any more", () => {
		const community = SIDEBAR_ITEMS.find((item) => item.id === "community");
		expect(community?.children?.map((c) => c.id)).not.toContain("chat");
	});

	test("the open page under a tab wins over the tab", () => {
		expect(activeNav(SIDEBAR_ITEMS, "chat")).toEqual({
			child: null,
			top: "chat",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/leaderboards/seasons")).toEqual({
			child: "stats",
			top: "community",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/servers/sponsored/order")).toEqual({
			child: "sponsored",
			top: "community",
		});
		// The server list is the button beside PLAY (#1266), not a row.
		expect(activeNav(SIDEBAR_ITEMS, "site/servers/parties")).toEqual({
			child: null,
			top: null,
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/forum/42")).toEqual({
			child: null,
			top: "community",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/market")).toEqual({
			child: null,
			top: "market",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/marketplace")).toEqual({
			child: null,
			top: null,
		});
		expect(activeNav(SIDEBAR_ITEMS, "downloads/hud")).toEqual({
			child: null,
			top: "downloads",
		});
	});

	test("a saved list keeps the player's order and what they hid", () => {
		const saved = {
			sections: [
				{
					hidden: ["chat", "feed"],
					id: "main",
					order: ["downloads", "chat", "home", "feed"],
				},
			],
			updatedAt: "2026-12-15T10:00:00.000Z",
			version: 1 as const,
		};
		const shown = sectionItems(MAIN, saved, "home");
		const ids = shown.map((item) => item.id);
		expect(ids.indexOf("downloads")).toBeLessThan(ids.indexOf("chat"));
		expect(ids.indexOf("chat")).toBeLessThan(ids.indexOf("home"));
		expect(ids.indexOf("home")).toBeLessThan(ids.indexOf("feed"));
		expect(ids).toContain("community");
		expect(ids).toContain("market");
		expect(shown.find((item) => item.id === "chat")?.hidden).toBe(true);
		expect(shown.find((item) => item.id === "feed")?.hidden).toBe(true);
	});

	test("a list saved while Chat sat under Community gets Chat back after Community", () => {
		const saved = {
			sections: [
				{
					hidden: [],
					id: "main",
					order: ["home", "community", "market", "feed", "servers"],
				},
			],
			updatedAt: "2026-12-18T12:00:00.000Z",
			version: 1 as const,
		};
		const ids = sectionItems(MAIN, saved, "home").map((item) => item.id);
		expect(ids.slice(0, 4)).toEqual(["home", "community", "chat", "market"]);
	});

	test("Servers is the button beside PLAY, not a row (#1266)", () => {
		expect(SIDEBAR_ITEMS.map((item) => item.id)).not.toContain("servers");
		expect(SERVERS_PLACE).toBe("site/servers");
		expect(isServersPlace("site/servers")).toBe(true);
		expect(isServersPlace("site/servers/parties")).toBe(true);
		// Sponsored servers stays Community's page.
		expect(isServersPlace("site/servers/sponsored")).toBe(false);
		expect(isServersPlace("site/serversx")).toBe(false);
		expect(isServersPlace("home")).toBe(false);
	});

	test("a list saved with the old Servers row loses it and keeps the rest", () => {
		const saved = {
			sections: [
				{
					hidden: ["chat"],
					id: "main",
					order: ["servers", "downloads", "custom", "chat"],
				},
			],
			updatedAt: "2026-12-01T12:00:00.000Z",
			version: 1 as const,
		};
		const ids = sectionItems(MAIN, saved, "home").map((item) => item.id);
		expect(ids).not.toContain("servers");
		// The saved rows keep their order; HUDs, which the save never had,
		// slots in after its default neighbour Downloads.
		expect(ids.slice(0, 3)).toEqual(["downloads", "huds", "custom"]);
	});
});
