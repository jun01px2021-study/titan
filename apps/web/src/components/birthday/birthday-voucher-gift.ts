import type { MyVouchers } from "@hype/contracts/vouchers";

export type GiftVoucher = MyVouchers["items"][number];

/**
 * This year's gift from titan.tf (#222) in the vouchers a player can use.
 * Staff can let one last a year, so last year's may still work beside it: the
 * newest wins, and ids grow with time.
 */
export const newestGift = (
	vouchers: MyVouchers | undefined
): GiftVoucher | undefined =>
	vouchers?.items
		.filter((voucher) => voucher.gift)
		.toSorted((a, b) => (a.id < b.id ? 1 : -1))[0];
