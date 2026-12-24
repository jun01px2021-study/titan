// The sentence about withdrawing gems in the docs (#524): it says the rate the
// server uses, and never promises winnings.
import { describe, expect, test } from "bun:test";
import { GEM_WITHDRAWAL_TEXT } from "@hype/contracts/gem-withdrawals";

import { WITHDRAW_GEMS_PER_REFINED } from "./constants";

describe("the text about withdrawing gems", () => {
	test("open: which gems, the rate, and never winnings", () => {
		expect(GEM_WITHDRAWAL_TEXT.open).toContain(
			`${WITHDRAW_GEMS_PER_REFINED.toLocaleString("en-US")} gems per Refined Metal`
		);
		expect(GEM_WITHDRAWAL_TEXT.open).toContain(
			"anything you win in a game of chance, can never be withdrawn"
		);
		expect(GEM_WITHDRAWAL_TEXT.open).not.toContain("cannot be withdrawn");
	});

	test("open: staff check first, and the gems come back if it fails", () => {
		expect(GEM_WITHDRAWAL_TEXT.steps).toContain("Staff check every order");
		expect(GEM_WITHDRAWAL_TEXT.steps).toContain(
			"declined, expires or is cancelled, your gems come back"
		);
		expect(GEM_WITHDRAWAL_TEXT.steps).toContain("staff look at your order");
	});

	test("closed: gems cannot leave", () => {
		expect(GEM_WITHDRAWAL_TEXT.closed).toContain("cannot be withdrawn");
	});
});
