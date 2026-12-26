"use client";

import dynamic from "next/dynamic";

/** Not what a page is opened for: its code comes after the first load. */
export const LiveTradeFloat = dynamic(
	() => import("./live-trade-float").then((m) => m.LiveTradeFloat),
	{ ssr: false }
);
