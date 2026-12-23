"use client";

import { Button } from "@hype/ui/components/button";
import { useState } from "react";

import { RingingBell, useRises } from "@/components/core/micro/ringing-bell";
import { useNoticeToasts } from "@/components/notify/system-notice";

import { BellSheet } from "./bell-sheet";

export { bellLabel } from "./bell-label";

/** The bell of the staff console's phone top bar: the drawer of the phone bar's. */
export function NotificationsBell({ unread }: { unread: number }) {
	const [open, setOpen] = useState(false);
	const rises = useRises(unread);
	useNoticeToasts(unread);

	return (
		<BellSheet
			onOpenChange={setOpen}
			open={open}
			trigger={<Button className="relative" size="icon-sm" variant="ghost" />}
			unread={unread}
		>
			<RingingBell unread={unread} />
			{unread > 0 ? (
				<span
					aria-hidden="true"
					className="badge-pop absolute top-0.5 right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-foreground px-1 font-semibold text-[9px] text-background tabular-nums"
					data-pop={rises > 0 ? "" : undefined}
					key={rises}
				>
					{unread > 99 ? "99+" : String(unread)}
				</span>
			) : null}
		</BellSheet>
	);
}
