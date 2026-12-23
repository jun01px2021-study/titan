"use client";

import { usePathname } from "next/navigation";

import { ContractsMerchant } from "@/components/merchants/merchants";

import { BIG_TABS, TAB_HREF } from "./hub-tabs";

/**
 * The Handler above the tabs of Contracts (#1602). On the board's tabs he
 * stands in the banner of the open tab instead (#1667), the Guild tab shows
 * the guild there, and a bare /contracts moves on to a tab at once.
 */
export function TabsMerchant() {
	const pathname = usePathname();
	const big = BIG_TABS.some((tab) => TAB_HREF[tab] === pathname);
	return pathname === "/contracts" || big ? null : <ContractsMerchant />;
}
