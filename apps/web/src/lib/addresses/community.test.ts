/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { cleanAddress } from "../clean-addresses";

/** Where `/path?query` leads now; null when it is no old address. */
const moved = (address: string) => {
	const { pathname, search } = new URL(address, "https://titan.tf");
	return cleanAddress(pathname, search);
};

const MOVED: readonly (readonly [string, string])[] = [
	["/updates?type=blog", "/updates/blog"],
	["/updates?type=patch", "/updates/patches"],
	["/updates?type=event", "/updates/events"],
	[
		"/updates?q=medic&type=patch&year=2017&page=2",
		"/updates/patches?q=medic&year=2017&page=2",
	],
	["/updates?type=nothing&year=2017", "/updates?year=2017"],
	["/votes?scope=mine", "/votes/mine"],
	["/votes?scope=all&search=map", "/votes?search=map"],
	["/workshop?scope=mine", "/workshop/mine"],
	[
		"/workshop?types=Map&scope=mine&sort=top",
		"/workshop/mine?types=Map&sort=top",
	],
	["/workshop/collections?scope=mine", "/workshop/collections/mine"],
	[
		"/workshop/collections?scope=mine&sort=new",
		"/workshop/collections/mine?sort=new",
	],
	["/workshop/favourites?tab=collections", "/workshop/favourites/collections"],
	["/workshop/favourites?tab=submissions", "/workshop/favourites"],
];

/** Real filters, sorting, search and paging: these stay as they are. */
const KEPT = [
	"/updates",
	"/updates?year=2017&q=medic&page=2",
	"/votes?search=map",
	"/workshop?scope=favourites",
	"/workshop?scope=mine%2Cothers&types=Map",
	"/workshop/collections?by=76561198000000000&sort=new",
];

describe("old community addresses", () => {
	test.each(MOVED)("%s is %s, in one step", (from, to) => {
		expect(moved(from)).toBe(to);
		expect(moved(to)).toBeNull();
	});

	test.each(KEPT)("%s stays", (address) => {
		expect(moved(address)).toBeNull();
	});
});
