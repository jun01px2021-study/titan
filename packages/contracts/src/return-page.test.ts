import { describe, expect, test } from "bun:test";

import { safeReturnPage, safeReturnPath } from "./return-page";

const ELSEWHERE = [
	"https://evil.example/",
	"//evil.example/",
	"/\\evil.example/",
	"/\t/evil.example/",
	"\\\\evil.example",
	"javascript:alert(1)",
	"evil.example",
	"",
];

describe("the page a sign-in goes back to", () => {
	test("a path on this site passes as it is", () => {
		for (const path of ["/", "/tickets/new", "/shop?sort=new#top"]) {
			expect(safeReturnPath(path)).toBe(path);
		}
	});

	test("an address of another site is refused", () => {
		for (const value of ELSEWHERE) {
			expect(safeReturnPath(value)).toBeUndefined();
			expect(safeReturnPage(value)).toBeUndefined();
		}
		expect(safeReturnPath(null)).toBeUndefined();
		expect(safeReturnPage(undefined)).toBeUndefined();
	});

	test("a link by email goes to a page, never to the API or sign-in", () => {
		expect(safeReturnPage("/tickets/new?a=1")).toBe("/tickets/new?a=1");
		for (const value of [
			"/",
			"/api/auth/callback/discord?code=1",
			"/shop/../api/auth/sign-out",
			"/shop/..//api/auth/sign-out",
			"/%61pi/auth/sign-out",
			"/login?callbackURL=/shop",
			`/${"a".repeat(500)}`,
		]) {
			expect(safeReturnPage(value)).toBeUndefined();
		}
	});
});
