import { describe, expect, test } from "bun:test";

import { readEmailLink } from "./email-link";

const TOKEN = "a1".repeat(24);

describe("the emailed sign-in link", () => {
	test("gives the token and the page it was asked from", () => {
		const to = encodeURIComponent("/shop?sort=new&page=2");
		expect(readEmailLink(`#t=${TOKEN}&to=${to}`)).toEqual({
			returnTo: "/shop?sort=new&page=2",
			token: TOKEN,
		});
		expect(readEmailLink(`#t=${TOKEN}`)).toEqual({
			returnTo: undefined,
			token: TOKEN,
		});
	});

	test("never leads to another site", () => {
		for (const to of ["https://evil.example/", "//evil.example", "/\\evil"]) {
			const link = `#t=${TOKEN}&to=${encodeURIComponent(to)}`;
			expect(readEmailLink(link).returnTo).toBeUndefined();
		}
	});

	test("a broken token is no token", () => {
		expect(readEmailLink("").token).toBeNull();
		expect(readEmailLink("#t=short").token).toBeNull();
	});
});
