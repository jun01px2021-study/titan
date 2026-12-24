import { describe, expect, test } from "bun:test";

import { accountRole, hasOwnPlus } from "./account-role";
import type { Account } from "./types";

const NOW = Date.parse("2026-12-25T00:00:00.000Z");
const LATER = { plusUntil: "2027-01-25T00:00:00.000Z" };

const account = (role: string, fields: Partial<Account> = {}): Account => ({
	balances: {},
	level: 1,
	plus: false,
	unreadNotifications: 0,
	user: { id: "u1", image: null, name: "Scout", role, steamId: null },
	...fields,
});

describe("Titan+ of your own (#1502)", () => {
	test("a player has it when the site says so", () => {
		expect(hasOwnPlus(account("user", { plus: true }), NOW)).toBe(true);
		expect(hasOwnPlus(account("user"), NOW)).toBe(false);
	});

	test("staff have it only until its end date", () => {
		const staff = (profile?: Account["profile"]) =>
			hasOwnPlus(account("admin", { plus: true, profile }), NOW);
		expect(staff(LATER)).toBe(true);
		expect(staff({ plusUntil: "2026-12-24T00:00:00.000Z" })).toBe(false);
		expect(staff({ plusUntil: null })).toBe(false);
		expect(staff()).toBe(false);
	});

	test("the role behind the second step counts as staff", () => {
		const me = account("user", { plus: true, twoStep: { role: "mod" } });
		expect(accountRole(me)).toBe("mod");
		expect(hasOwnPlus(me, NOW)).toBe(false);
		expect(hasOwnPlus({ ...me, profile: LATER }, NOW)).toBe(true);
	});
});
