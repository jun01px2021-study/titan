"use client";

import { usePathname } from "next/navigation";

import { ContractsMerchant } from "@/components/merchants/merchants";

import { isBoardTab, tabOfPath } from "./hub-tabs";

/**
 * The Handler above the tabs of Contracts (#1602). On the board's three tabs
 * he stands in the banner of the open tab instead (#1667), and a bare
 * /contracts moves on to a tab at once.
 */
export function TabsMerchant() {
	const pathname = usePathname();
	const tab = tabOfPath(pathname);
	return pathname === "/contracts" || (tab && isBoardTab(tab)) ? null : (
		<ContractsMerchant />
	);
}
