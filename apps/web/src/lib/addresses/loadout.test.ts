/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { LOADOUT_PAGES } from "@/config/loadout-pages";

import { cleanAddress } from "../clean-addresses";

describe("old addresses of the Loadout", () => {
	test.each([
		["/loadout?tab=site", "/loadout/site"],
		["/loadout?tab=cosmetics", "/loadout/cosmetics"],
		["/loadout?tab=tf2", "/loadout/tf2"],
		["/loadout?tab=tf2&view=browse", "/loadout/tf2/browse"],
		["/loadout?tab=tf2&view=mine", "/loadout/tf2/mine"],
		// The shared loadout and the filters stay in the link.
		["/loadout?tab=tf2&l=abc123", "/loadout/tf2?l=abc123"],
		[
			"/loadout?tab=tf2&c=soldier&primary=18-k3-w2&team=blu",
			"/loadout/tf2?c=soldier&primary=18-k3-w2&team=blu",
		],
		[
			"/loadout?tab=tf2&view=browse&cls=spy&sort=saves",
			"/loadout/tf2/browse?cls=spy&sort=saves",
		],
		["/loadout?tab=site&avatar=choose", "/loadout/site?avatar=choose"],
		// A part or a view it never had opens what it opened before.
		["/loadout?tab=hats", "/loadout"],
		["/loadout?tab=toString", "/loadout"],
		["/loadout?tab=tf2&view=hats", "/loadout/tf2"],
	])("%s leads to %s", (from, to) => {
		const [path = "", search = ""] = from.split("?");
		expect(cleanAddress(path, `?${search}`)).toBe(to);
	});

	test("an address without a part stays", () => {
		expect(cleanAddress("/loadout", "")).toBeNull();
		expect(cleanAddress("/loadout", "?preset=b")).toBeNull();
	});

	test("a new address is never an old one: one step is enough", () => {
		for (const { path } of Object.values(LOADOUT_PAGES)) {
			expect(cleanAddress(path, "?l=abc123&cls=spy")).toBeNull();
		}
	});
});
