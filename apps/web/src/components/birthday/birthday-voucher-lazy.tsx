"use client";

// The voucher line of the birthday banner as a chunk of its own
// (next/dynamic), so a profile without a birthday loads none of it (webperf
// first-load budget). It still renders on the server with the banner.

import dynamic from "next/dynamic";

export const BirthdayVoucherLazy = dynamic(() =>
	import("./birthday-voucher").then((m) => m.BirthdayVoucher)
);
