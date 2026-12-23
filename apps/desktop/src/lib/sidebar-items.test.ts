/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	accountItems,
	activeNav,
	isServersPlace,
	placeOfItem,
	SERVERS_PLACE,
	SIDEBAR_ITEMS,
} from "./sidebar-items";

const topOf = (current: string) => activeNav(SIDEBAR_ITEMS, current).top;

describe("sidebar items (#1672)", () => {
	test("the launcher's own seven rows, in this order", () => {
		expect(
			SIDEBAR_ITEMS.map((item) => [item.label, placeOfItem(item)])
		).toEqual([
			["Home", "home"],
			["Chat", "chat"],
			["Feed", "feed"],
			["Downloads", "downloads"],
			["HUDs", "huds"],
			["Installations", "custom"],
			["Studio", "site/studio/film"],
		]);
	});

	test("Studio is a main row and has left the account menu", () => {
		expect(accountItems("1").map((item) => item.label)).toEqual([
			"Account",
			"Profile",
			"Settings",
		]);
	});

	test("no two rows share an icon, and every id is used once", () => {
		const all = [...SIDEBAR_ITEMS, ...accountItems()];
		expect(new Set(all.map((item) => item.icon)).size).toBe(all.length);
		expect(new Set(all.map((item) => item.id)).size).toBe(all.length);
	});

	test("the open page lights its row, other titan.tf pages light none", () => {
		expect(topOf("chat")).toBe("chat");
		expect(topOf("downloads/hud")).toBe("downloads");
		// Any page of the Studio is Studio's, the HUD builder too.
		expect(topOf("site/studio/film")).toBe("studio");
		expect(topOf("site/studio/hud")).toBe("studio");
		expect(topOf("site/studios")).toBeNull();
		for (const page of ["market", "forum/42", "inventory", "servers"]) {
			expect(topOf(`site/${page}`)).toBeNull();
		}
	});

	test("a row under another one wins over it, and keeps it lit", () => {
		const items = SIDEBAR_ITEMS.map((item) =>
			item.id === "downloads"
				? { ...item, children: SIDEBAR_ITEMS.slice(4, 6) }
				: item
		);
		expect(activeNav(items, "downloads")).toEqual({
			child: null,
			top: "downloads",
		});
		expect(activeNav(items.slice(0, 4), "custom")).toEqual({
			child: "custom",
			top: "downloads",
		});
	});

	test("Servers is in PLAY's menu, not a row (#1505)", () => {
		expect(SIDEBAR_ITEMS.map((item) => item.id)).not.toContain("servers");
		expect(SERVERS_PLACE).toBe("site/servers");
		expect(isServersPlace("site/servers")).toBe(true);
		expect(isServersPlace("site/servers/parties")).toBe(true);
		expect(isServersPlace("site/servers/sponsored")).toBe(true);
		expect(isServersPlace("site/serversx")).toBe(false);
		expect(isServersPlace("home")).toBe(false);
	});
});
