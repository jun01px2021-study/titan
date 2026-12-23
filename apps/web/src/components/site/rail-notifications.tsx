"use client";

import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useMediaQuery } from "@hype/ui/hooks/use-media-query";
import { LYING_PHONE_QUERY } from "@hype/ui/lib/phone";
import { cn } from "@hype/ui/lib/utils";
import { BellIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { type CSSProperties, useState } from "react";

import { useRises } from "@/components/core/micro/ringing-bell";
import {
	FOCUS,
	RAIL_MENU,
	RowIcon,
	useRailAnchor,
} from "@/components/site/nav-row";
import { isActivePath } from "@/config/nav";
import { bellLabel } from "./bell-label";
import { BellSheet } from "./bell-sheet";

// The list loads on first open, so the shell does not carry it.
const NotificationsPanel = dynamic(
	() => import("./notifications-panel").then((m) => m.NotificationsPanel),
	{ loading: () => <Skeleton className="m-3 h-40" /> }
);

/** The bell fades in with the last rows of the menu, as the account does. */
const LATE = { "--i": 6 } as CSSProperties;

/**
 * The rail's bell, inside the account row (rail-account.tsx, #742, the
 * launcher's pattern):
 * - open rail: a round bell to the right of the account button. Its 3rem
 *   slot sits at the open rail's right edge (13rem in), so the closed rail
 *   clips it and nothing moves while it fades in.
 * - closed rail: no bell; the unread count is a small badge on the avatar,
 *   and clicking the badge opens the same list.
 * The list opens beside the closed rail, top aligned with the row, with a
 * link to the full page; the rail stays closed while it is open
 * (`useRailAnchor`). Phones keep their own bell in the phone bar; one on its
 * side that is wide enough for the rail gets the same drawer here (#1788).
 */
export function RailNotifications({
	pathname,
	unread,
}: {
	pathname: string;
	unread: number;
}) {
	const active = isActivePath(pathname, "/notifications");
	const [open, setOpen] = useState(false);
	const { anchor, ref } = useRailAnchor<HTMLButtonElement>();
	const lying = useMediaQuery(LYING_PHONE_QUERY);
	const look = {
		className: cn(
			"rail-label group absolute top-0 grid size-12 place-items-center rounded-full hover:bg-muted/60",
			FOCUS,
			active && "bg-muted"
		),
		"data-rail-bell": "",
		"data-rail-menu": "",
		style: LATE,
		title: "Notifications",
	};
	const face = (
		<RowIcon active={active} badge={unread || undefined} bell icon={BellIcon} />
	);
	return (
		<>
			{lying ? (
				<BellSheet
					onOpenChange={setOpen}
					open={open}
					trigger={
						<button
							{...look}
							data-popup-open={open ? "" : undefined}
							type="button"
						/>
					}
					unread={unread}
				>
					{face}
				</BellSheet>
			) : (
				<Popover onOpenChange={setOpen} open={open}>
					<PopoverTrigger {...look} aria-label={bellLabel(unread)} ref={ref}>
						{face}
					</PopoverTrigger>
					<PopoverContent
						{...RAIL_MENU}
						anchor={anchor}
						className="max-h-(--available-height) w-[22rem] gap-0 overflow-hidden p-0"
					>
						<NotificationsPanel
							onNavigate={() => setOpen(false)}
							unread={unread}
						/>
					</PopoverContent>
				</Popover>
			)}
			{unread > 0 ? (
				<AvatarBadge onOpen={() => setOpen(true)} unread={unread} />
			) : null}
		</>
	);
}

/**
 * The closed rail's unread count on the avatar's top right corner. A mouse
 * opens the rail on its way here, so this is mostly the tap target of a
 * touch screen; it fades out with the open rail, and stops taking clicks
 * there (rail.css). Keyboards reach the list through the bell, which opens
 * the rail when focused, so this one stays out of the tab order.
 */
function AvatarBadge({
	onOpen,
	unread,
}: {
	onOpen: () => void;
	unread: number;
}) {
	const rises = useRises(unread);
	return (
		<button
			aria-hidden="true"
			className="rail-closed-only absolute top-0.5 left-7 z-10 grid min-h-5 min-w-5 place-items-center rounded-full"
			data-rail-badge=""
			onClick={onOpen}
			tabIndex={-1}
			type="button"
		>
			<span
				className="badge-pop flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 font-bold text-[10px] text-brand-foreground leading-none ring-2 ring-background"
				data-pop={rises > 0 ? "" : undefined}
				// A new key pops the badge again for each new notification.
				key={rises}
			>
				{unread > 99 ? "99+" : String(unread)}
			</span>
		</button>
	);
}
