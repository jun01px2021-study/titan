/// <reference types="bun" />
// Sign in with an emailed link (#208): the pure parts of the plugin.
import { describe, expect, test } from "bun:test";

import { isStaff, normalizeEmail, tokenIdentifier } from "./email-link";

describe("email link sign-in", () => {
	test("addresses are trimmed and lowercased; anything else is refused", () => {
		expect(normalizeEmail("  Player@Example.COM ")).toBe("player@example.com");
		expect(normalizeEmail("not an email")).toBeNull();
		expect(normalizeEmail("a@b")).toBeNull();
		expect(normalizeEmail(`${"a".repeat(250)}@b.co`)).toBeNull();
	});

	test("only a hash of the token is stored", () => {
		const token = "a".repeat(48);
		const id = tokenIdentifier(token);
		expect(id.startsWith("email-link:")).toBe(true);
		expect(id).not.toContain(token);
		expect(tokenIdentifier(token)).toBe(id);
		expect(tokenIdentifier("b".repeat(48))).not.toBe(id);
	});

	test("staff never get a link", () => {
		expect(isStaff({ role: "user" })).toBe(false);
		expect(isStaff({ role: null })).toBe(false);
		expect(isStaff({ role: "mod" })).toBe(true);
		expect(isStaff({ role: "user,admin" })).toBe(true);
		expect(isStaff({ role: "root" })).toBe(true);
	});
});
