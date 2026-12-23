"use client";

import { BottomSheet } from "@hype/ui/components/bottom-sheet";
import {
	type ButtonHTMLAttributes,
	cloneElement,
	type ReactElement,
	type ReactNode,
} from "react";

import { bellLabel } from "./bell-label";
import { NotificationsPanel } from "./notifications-panel-lazy";

/**
 * The bell of a phone, one for the whole site (#1788): the button it is given
 * and the latest notifications as a drawer from the bottom, at most half the
 * screen high, the list scrolling inside. The phone bar, the staff console's
 * top bar and the rail of a phone on its side each bring their own button.
 */
export function BellSheet({
	children,
	onOpenChange,
	open,
	trigger,
	unread,
}: {
	/** What the button shows. */
	children: ReactNode;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	trigger: ReactElement<ButtonHTMLAttributes<HTMLButtonElement>>;
	unread: number;
}) {
	return (
		<>
			{cloneElement(
				trigger,
				{
					"aria-expanded": open,
					"aria-haspopup": "dialog",
					"aria-label": bellLabel(unread),
					onClick: () => onOpenChange(true),
				},
				children
			)}
			<BottomSheet
				onOpenChange={onOpenChange}
				open={open}
				title="Notifications"
			>
				<NotificationsPanel
					inSheet
					onNavigate={() => onOpenChange(false)}
					unread={unread}
				/>
			</BottomSheet>
		</>
	);
}
