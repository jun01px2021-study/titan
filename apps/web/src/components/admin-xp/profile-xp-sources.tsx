"use client";

import {
	ADMIN_XP_SOURCE_NAMES,
	type AdminBadge,
	type AdminXpSourceTotal,
} from "@hype/contracts/admin-xp";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { useState } from "react";
import { AdminRankBadge } from "@/components/admin-xp/rank-badge";
import { Num } from "@/components/core/num";

const TITLE = "Where the admin XP came from";

/** XP and actions per source, largest first, then the total (#1202). */
function SourceList({
	rows,
	total,
}: {
	rows: AdminXpSourceTotal[];
	total: number;
}) {
	const sorted = rows
		.filter((r) => r.count > 0 || r.xp !== 0)
		.sort((a, b) => b.xp - a.xp);
	return (
		<ul className="space-y-1.5 text-sm">
			{sorted.map((r) => (
				<li
					className="flex items-baseline justify-between gap-3"
					key={r.source}
				>
					<span className="min-w-0 truncate">
						{ADMIN_XP_SOURCE_NAMES[r.source] ?? r.source}
					</span>
					<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
						<Num value={r.count} /> {r.count === 1 ? "action" : "actions"}
						{" · "}
						<span className="font-medium text-foreground">
							<Num suffix=" XP" value={r.xp} />
						</span>
					</span>
				</li>
			))}
			<li className="flex items-baseline justify-between gap-3 border-t pt-1.5 font-medium">
				<span>Total</span>
				<span className="tabular-nums">
					<Num suffix=" XP" value={total} />
				</span>
			</li>
		</ul>
	);
}

/**
 * The admin level chip of a public profile (#1203). When the payload traces
 * the XP per source (#1202), the chip opens that list: a popover, a bottom
 * sheet on phones.
 */
export function ProfileAdminXpChip({
	badge,
}: {
	badge: AdminBadge | null | undefined;
}) {
	const [open, setOpen] = useState(false);
	const phone = useIsMobile();
	const rows = badge?.bySource ?? [];
	if (!badge || rows.length === 0 || badge.xp === undefined) {
		return <AdminRankBadge badge={badge} variant="level" />;
	}
	const list = <SourceList rows={rows} total={badge.xp} />;
	const chip = <AdminRankBadge badge={badge} variant="level" />;
	const triggerClass =
		"max-w-full cursor-pointer rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring";
	if (phone) {
		return (
			<>
				<button
					aria-expanded={open}
					aria-haspopup="dialog"
					className={triggerClass}
					onClick={() => setOpen(true)}
					type="button"
				>
					{chip}
				</button>
				<BottomSheet onOpenChange={setOpen} open={open} title={TITLE}>
					<SheetBody className="px-4 pt-2 pb-4">{list}</SheetBody>
				</BottomSheet>
			</>
		);
	}
	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger className={triggerClass}>{chip}</PopoverTrigger>
			<PopoverContent align="start" className="w-80 p-3">
				<p className="font-medium text-sm">{TITLE}</p>
				{list}
			</PopoverContent>
		</Popover>
	);
}
