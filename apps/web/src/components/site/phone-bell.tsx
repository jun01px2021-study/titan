"use client";

import { cn } from "@hype/ui/lib/utils";
import { useState } from "react";

import { RingingBell, useRises } from "@/components/core/micro/ringing-bell";

import { BellSheet } from "./bell-sheet";

/** The bell: it rings and its dot pops when a notification arrives. */
function AlertsGlyph({ active, unread }: { active: boolean; unread: number }) {
	const rises = useRises(unread);
	return (
		<span className="relative">
			<RingingBell
				className={cn(
					"size-6",
					active ? "text-foreground" : "text-foreground/75"
				)}
				strokeWidth={active ? 2.4 : 1.8}
				unread={unread}
			/>
			{unread > 0 ? (
				<span
					aria-hidden="true"
					className={cn(
						"badge-pop absolute -top-1 -right-1.5 size-2.5 rounded-full bg-brand ring-2",
						active ? "ring-background" : "ring-muted"
					)}
					data-pop={rises > 0 ? "" : undefined}
					key={rises}
				/>
			) : null}
		</span>
	);
}

/**
 * The phone bar's bell, right beside the avatar that opens the menu and the
 * account (#742): it opens the latest notifications as a drawer from the
 * bottom (bell-sheet.tsx). Loaded with next/dynamic from the bar, only for a
 * signed-in viewer.
 */
export function PhoneBell({
	active,
	item,
	pill,
	unread,
}: {
	/** The notifications page is open. */
	active: boolean;
	/** The bar's slot and pill classes (bottom-tabs.tsx). */
	item: string;
	pill: string;
	unread: number;
}) {
	const [open, setOpen] = useState(false);
	const lit = open || active;
	return (
		<BellSheet
			onOpenChange={setOpen}
			open={open}
			trigger={<button className={item} type="button" />}
			unread={unread}
		>
			<span className={cn(pill, lit && "bg-background")}>
				<AlertsGlyph active={lit} unread={unread} />
			</span>
		</BellSheet>
	);
}
