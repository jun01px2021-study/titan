/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { INVENTORY_PAGES } from "@/config/inventory-pages";
import { LOADOUT_PAGES } from "@/config/loadout-pages";

import { cleanAddress } from "../clean-addresses";

describe("old addresses of the Loadout and the inventory", () => {
	test.each([
		["/loadout?tab=site", "/loadout/website"],
		["/loadout?tab=cosmetics", "/shop?category=Site+Look"],
		["/loadout?tab=tf2", "/loadout/builder"],
		["/loadout?tab=tf2&view=browse", "/loadout/builder/browse"],
		["/loadout?tab=tf2&view=mine", "/loadout/builder/mine"],
		// The shared loadout and the filters stay in the link.
		["/loadout?tab=tf2&l=abc123", "/loadout/builder?l=abc123"],
		[
			"/loadout?tab=tf2&c=soldier&primary=18-k3-w2&team=blu",
			"/loadout/builder?c=soldier&primary=18-k3-w2&team=blu",
		],
		[
			"/loadout?tab=tf2&view=browse&cls=spy&sort=saves",
			"/loadout/builder/browse?cls=spy&sort=saves",
		],
		["/loadout?tab=site&avatar=choose", "/loadout/website?avatar=choose"],
		// A part or a view it never had opens what it opened before.
		["/loadout?tab=hats", "/loadout"],
		["/loadout?tab=toString", "/loadout"],
		["/loadout?tab=tf2&view=hats", "/loadout/builder"],
		["/inventory?mode=sell", "/inventory/quicksell"],
		["/inventory?mode=delete", "/inventory/quick-delete"],
		["/inventory?mode=favourite", "/inventory/quick-favourite"],
		["/inventory?mode=group", "/inventory/speed-favourite"],
		[
			"/inventory?category=Trail&mode=sell&q=hat",
			"/inventory/quicksell?category=Trail&q=hat",
		],
		["/inventory?mode=inspect", "/inventory"],
	])("%s leads to %s", (from, to) => {
		const [path = "", search = ""] = from.split("?");
		expect(cleanAddress(path, `?${search}`)).toBe(to);
	});

	test("an address without a part stays", () => {
		expect(cleanAddress("/loadout", "")).toBeNull();
		expect(cleanAddress("/loadout", "?preset=b")).toBeNull();
		expect(cleanAddress("/inventory", "?category=Chest&q=hat")).toBeNull();
	});

	test("a new address is never an old one: one step is enough", () => {
		for (const { path } of Object.values(LOADOUT_PAGES)) {
			expect(cleanAddress(path, "?l=abc123&cls=spy")).toBeNull();
		}
		for (const { path } of Object.values(INVENTORY_PAGES)) {
			expect(cleanAddress(path, "?category=Chest")).toBeNull();
		}
	});
});
