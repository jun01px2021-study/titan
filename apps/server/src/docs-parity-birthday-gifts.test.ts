// The birthdays docs page quotes the birthday gift rules: each number on it
// is compared with the constant the server enforces (docs/CONVENTIONS.md
// "Runtime testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	BIRTHDAY_GIFT_MAX_ITEMS,
	BIRTHDAY_GIFT_NOTE_MAX,
	BIRTHDAY_GIFT_WINDOW_DAYS,
} from "@hype/contracts/birthday-gifts";
import {
	BIRTHDAY_VOUCHER_DEFAULT,
	BIRTHDAY_VOUCHER_GAP_DAYS,
	BIRTHDAY_VOUCHER_WAIT_DAYS,
} from "@hype/contracts/birthday-voucher-limits";
import { FRIEND_MIN_AGE_DAYS } from "@hype/contracts/friends";

const page = readFileSync(
	join(import.meta.dir, "../../fumadocs/content/docs/community/birthdays.mdx"),
	"utf8"
).replaceAll("\r\n", "\n");

describe("birthdays docs quote the gift rules", () => {
	test("friends for at least FRIEND_MIN_AGE_DAYS days", () => {
		expect(page).toContain(`for at least **${FRIEND_MIN_AGE_DAYS} days**`);
	});

	test("the gift window", () => {
		expect(page).toContain(
			`**on your friend's birthday and for ${BIRTHDAY_GIFT_WINDOW_DAYS} days after it**`
		);
	});

	test("what a gift holds", () => {
		expect(page).toContain(`**1 to ${BIRTHDAY_GIFT_MAX_ITEMS} items**`);
		expect(page).toContain("**items only**");
	});

	test("the note", () => {
		expect(page).toContain(
			`**note of up to ${BIRTHDAY_GIFT_NOTE_MAX} characters**`
		);
	});

	test("once per birthday, never expires", () => {
		expect(page).toContain("**one gift per friend per birthday**");
		expect(page).toContain("Presents **never expire**");
	});
});

describe("birthdays docs quote the gift from titan.tf", () => {
	test("what it is until staff change it", () => {
		const { kind, validDays, value } = BIRTHDAY_VOUCHER_DEFAULT;
		expect(kind).toBe("fixed");
		expect(page).toContain(
			`**$${(value / 100).toFixed(2)} off** your cart, for **${validDays} days**`
		);
	});

	test("the wait for a new account and a new birthday, and once a year", () => {
		const days = BIRTHDAY_VOUCHER_WAIT_DAYS;
		expect(page).toContain(`must be at least **${days} days** old`);
		expect(page).toContain(`at least\n  **${days} days** before the day`);
		expect(page).toContain(
			`at least **${BIRTHDAY_VOUCHER_GAP_DAYS} days** after your last gift`
		);
	});
});
