import { describe, expect, test } from "bun:test";

import {
	isPlusActive,
	shownName,
	USER_BADGE_LABELS,
	userBadge,
} from "./user-cards";

test("shownName: no chat colour codes, but never an empty name for a code", () => {
	expect(shownName("<#ef8141>Poot Man")).toBe("Poot Man");
	expect(shownName("Plain")).toBe("Plain");
	expect(shownName("<#ef8141>")).toBe("<#ef8141>");
	expect(shownName(null)).toBe("");
});

describe("userBadge (shared author-card badge rule)", () => {
	const future = new Date(Date.now() + 60_000);
	const past = new Date(Date.now() - 60_000);

	test("highest staff role wins, including multi-role strings", () => {
		expect(userBadge("user,admin", null)).toBe("admin");
		expect(userBadge("mod,root", future)).toBe("root");
		expect(userBadge("mod", future)).toBe("mod");
	});

	test("Titan+ only while active, and only without a staff role", () => {
		expect(userBadge("user", future)).toBe("plus");
		expect(userBadge("user", past)).toBeNull();
		expect(userBadge(null, undefined)).toBeNull();
		expect(isPlusActive(past)).toBe(false);
	});

	test("legacy labels", () => {
		expect(USER_BADGE_LABELS.root).toBe("Admin");
		expect(USER_BADGE_LABELS.plus).toBe("Titan+");
	});
});
