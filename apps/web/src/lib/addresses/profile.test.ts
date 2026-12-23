/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { LEADERBOARD_CHILDREN } from "@/config/leaderboard-pages";
import { cleanAddress } from "@/lib/clean-addresses";

/** Where an old address leads; it must be there in one step. */
function movedTo(address: string): string | null {
	const { pathname, search } = new URL(address, "https://titan.tf");
	const to = cleanAddress(pathname, search);
	if (to) {
		const next = new URL(to, "https://titan.tf");
		expect(cleanAddress(next.pathname, next.search)).toBeNull();
	}
	return to;
}

describe("old leaderboard addresses", () => {
	test("each board has its own", () => {
		expect(movedTo("/leaderboards?tab=couples")).toBe("/leaderboards/couples");
		expect(movedTo("/leaderboards?tab=couples&sort=new&page=2")).toBe(
			"/leaderboards/couples?sort=new&page=2"
		);
		for (const { href } of LEADERBOARD_CHILDREN) {
			expect(movedTo(`/leaderboards?tab=${href.split("/").at(-1)}`)).toBe(href);
		}
	});

	test("an unknown board is the Overall one; a scope stays a filter", () => {
		expect(movedTo("/leaderboards?tab=nope&region=eu")).toBe(
			"/leaderboards?region=eu"
		);
		expect(movedTo("/leaderboards?region=eu")).toBeNull();
		expect(movedTo("/leaderboards")).toBeNull();
	});
});
