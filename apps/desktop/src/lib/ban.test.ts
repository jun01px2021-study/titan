import { describe, expect, test } from "bun:test";

import {
	BANNED_NOTICE_GAP_MS,
	banExpiry,
	banOf,
	isBannedAnswer,
	isBannedError,
	noteBanned,
	onBanned,
} from "./ban";
import type { Account } from "./types";

const account = (ban?: Account["ban"]): Account => ({
	balances: {},
	ban,
	level: 1,
	plus: false,
	unreadNotifications: 0,
	user: { id: "u1", image: null, name: "Scout", role: "user", steamId: null },
});

const BAN = {
	createdAt: "2026-12-01T00:00:00.000Z",
	expiresAt: "2026-12-31T00:00:00.000Z",
	id: "b1",
	permanent: false,
	reason: "Cheating",
};

test("only an account that carries a ban is banned", () => {
	expect(banOf(account(BAN))).toEqual(BAN);
	expect(banOf(account(null))).toBeNull();
	expect(banOf(account())).toBeNull();
	expect(banOf(null)).toBeNull();
	expect(banOf(undefined)).toBeNull();
});

describe("banExpiry", () => {
	const format = (iso: string) => `on ${iso.slice(0, 10)}`;

	test("a ban with an end says when", () => {
		expect(banExpiry(BAN, format)).toBe("Expires on 2026-12-31");
	});

	test("permanent, or without an end", () => {
		expect(banExpiry({ ...BAN, permanent: true }, format)).toBe("Permanent");
		expect(banExpiry({ expiresAt: null, permanent: false }, format)).toBe(
			"Permanent"
		);
	});
});

describe("ban refusals", () => {
	test("of a command: only the code BANNED", () => {
		expect(isBannedError({ code: "BANNED", message: "m" })).toBe(true);
		expect(isBannedError({ code: "FORBIDDEN", message: "m" })).toBe(false);
		expect(isBannedError(new Error("BANNED"))).toBe(false);
		expect(isBannedError("BANNED")).toBe(false);
		expect(isBannedError(null)).toBe(false);
	});

	test("of the website's components: a 403 BANNED, or a viewer with a ban", () => {
		const refused = (code: string) => ({
			body: JSON.stringify({ error: { code, message: "m" } }),
			status: 403,
		});
		const viewer = (ban: unknown) => ({
			body: JSON.stringify({ ban }),
			status: 200,
		});
		expect(isBannedAnswer("/api/social/feed", refused("BANNED"))).toBe(true);
		expect(isBannedAnswer("/api/social/feed", refused("FORBIDDEN"))).toBe(
			false
		);
		expect(isBannedAnswer("/api/core/viewer", viewer(BAN))).toBe(true);
		expect(isBannedAnswer("/api/core/viewer", viewer(null))).toBe(false);
		// Another player's ban isn't this account's.
		expect(isBannedAnswer("/api/social/profiles/x", viewer(BAN))).toBe(false);
		// Signed out, and a gateway's page.
		expect(
			isBannedAnswer("/api/core/viewer", { body: "null", status: 200 })
		).toBe(false);
		expect(isBannedAnswer("/api/x", { body: "<html>", status: 403 })).toBe(
			false
		);
	});

	test("listeners hear one notice per window", () => {
		let heard = 0;
		const stop = onBanned(() => {
			heard += 1;
		});
		const start = Date.now() + 10 * BANNED_NOTICE_GAP_MS;
		noteBanned(start);
		noteBanned(start + 1);
		expect(heard).toBe(1);
		noteBanned(start + BANNED_NOTICE_GAP_MS);
		expect(heard).toBe(2);
		stop();
		noteBanned(start + 3 * BANNED_NOTICE_GAP_MS);
		expect(heard).toBe(2);
	});
});
