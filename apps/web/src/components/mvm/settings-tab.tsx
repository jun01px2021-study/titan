"use client";

// The open tab of a settings dialog (#1951), for the fields inside: each part
// of a robot's, a tank's or a squad's settings shows on its own tab.

import { createContext, type ReactNode, useContext } from "react";

import type { SettingsTab } from "@/lib/mvm/settings-tabs";

const TabContext = createContext<SettingsTab>("robot");

export const SettingsTabProvider = TabContext.Provider;

export const useSettingsTab = () => useContext(TabContext);

/** What stands on one tab only. */
export function OnTab({
	children,
	tab,
}: {
	children: ReactNode;
	tab: SettingsTab;
}) {
	return useSettingsTab() === tab ? children : null;
}
