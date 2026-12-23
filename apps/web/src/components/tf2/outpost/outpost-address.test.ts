// The Outpost's page link: what a search writes into it is read back the same.
import { describe, expect, test } from "bun:test";

import {
	hasLook,
	OUTPOST_HOME,
	type OutpostAddress,
	readOutpost,
	writeOutpost,
} from "./outpost-address";

const SKIN_OR_WEAR = /itemSkin|itemWear/;

const SEARCH: OutpostAddress = {
	...OUTPOST_HOME,
	effect: 701,
	item: "scattergun",
	kind: "tf2",
	quality: "decorated",
	side: "want",
	skin: 14,
	wear: 1,
};

describe("the Outpost's link", () => {
	test("keeps a search by quality, skin, wear and effect", () => {
		const query = writeOutpost(SEARCH, "tab=tf2");
		expect(query).toContain("itemSkin=14&itemWear=1");
		expect(readOutpost(`?${query}`)).toEqual(SEARCH);
	});

	test("a cleared filter leaves the link", () => {
		const query = writeOutpost(SEARCH);
		const cleared = { ...SEARCH, skin: null, wear: null };
		expect(writeOutpost(cleared, query)).not.toMatch(SKIN_OR_WEAR);
	});

	test("a skin or wear that can't be one means any", () => {
		expect(readOutpost("?itemSkin=owl&itemWear=6")).toEqual(OUTPOST_HOME);
	});

	test("a skin or a wear alone is a search", () => {
		expect(hasLook(OUTPOST_HOME)).toBe(false);
		expect(hasLook({ ...OUTPOST_HOME, skin: 0 })).toBe(true);
		expect(hasLook({ ...OUTPOST_HOME, wear: 5 })).toBe(true);
	});
});
