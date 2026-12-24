// The yearly birthday gift from titan.tf (#222): a shop voucher only that
// player can use. Zod-free, for the form, the server and the docs test.
import type { VoucherKind } from "./voucher-discount";

export interface BirthdayVoucherRule {
	/** Off: nobody gets a gift. Vouchers already given keep working. */
	enabled: boolean;
	kind: VoucherKind;
	/** Days the voucher works. */
	validDays: number;
	/** Percent, or cents. */
	value: number;
}

/** What a player gets until staff save something else: $1.00 off, for 30 days. */
export const BIRTHDAY_VOUCHER_DEFAULT: BirthdayVoucherRule = {
	enabled: true,
	kind: "fixed",
	validDays: 30,
	value: 100,
};

/** The most staff can set. Every player gets this gift, so it stays small. */
export const BIRTHDAY_VOUCHER_LIMITS = {
	fixedCents: 5000,
	percent: 50,
	validDays: 365,
} as const;

/** The account and the saved birthday are both at least this many days old. */
export const BIRTHDAY_VOUCHER_WAIT_DAYS = 30;

/**
 * Fewest days between two gifts to one player. A little under a year: the
 * same birthday can come a day early (29 February, another time zone).
 */
export const BIRTHDAY_VOUCHER_GAP_DAYS = 360;

/** The most `value` can be for this kind of discount. */
export const birthdayVoucherMax = (kind: VoucherKind): number =>
	kind === "percent"
		? BIRTHDAY_VOUCHER_LIMITS.percent
		: BIRTHDAY_VOUCHER_LIMITS.fixedCents;
