"use client";

import type { ReactNode } from "react";

import { SidePanelDrawer } from "@/components/site/side-panel-drawer";

import { useHomeWidgets } from "./home-widgets-provider";

/**
 * Below `xl` Home's right panel has no column: the floating button in the
 * bottom right corner opens the whole panel (`children`: HomeRail, with its alerts, the
 * player's widgets in their order, the account cards and The community) in
 * a bottom drawer (#760, #1383). Closing it also leaves Customise widgets.
 */
export function HomePanelDrawer({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	const { setEditing } = useHomeWidgets();
	return (
		<SidePanelDrawer className={className} onClose={() => setEditing(false)}>
			{children}
		</SidePanelDrawer>
	);
}
