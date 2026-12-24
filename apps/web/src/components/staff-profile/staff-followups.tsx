import {
	STAFF_FOLLOWUP_STATES,
	type StaffFollowupRow,
	type StaffFollowupState,
	type StaffFollowups,
} from "@hype/contracts/staff-profile";
import {
	CheckCheckIcon,
	type LucideIcon,
	MessageCircleQuestionIcon,
	MessageSquareTextIcon,
} from "lucide-react";
import Link from "next/link";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { Num } from "@/components/core/num";
import { RelativeTime } from "@/components/site/relative-time";
import { type ChartColor, chartTint, chartVar } from "./source-style";

/** Asked waits on the staff member (red), written on root (grey), reviewed is decided (green). */
const STATE_STYLE: Record<
	StaffFollowupState,
	{ color: ChartColor; icon: LucideIcon; label: string }
> = {
	asked: { color: 2, icon: MessageCircleQuestionIcon, label: "Asked" },
	reviewed: { color: 4, icon: CheckCheckIcon, label: "Reviewed" },
	written: { color: 5, icon: MessageSquareTextIcon, label: "Written" },
};

/** One follow up: what was logged, where, when, and their answer if any. */
function FollowupRow({ row }: { row: StaffFollowupRow }) {
	const style = STATE_STYLE[row.state];
	const Icon = style.icon;
	return (
		<li className="flex items-start gap-3 rounded-lg px-2 py-2">
			<span
				aria-hidden
				className="flex size-7 shrink-0 items-center justify-center rounded-full"
				style={{
					backgroundColor: chartTint(style.color),
					color: chartVar(style.color),
				}}
			>
				<Icon className="size-3.5" />
			</span>
			<div className="min-w-0 flex-1 text-sm">
				<p className="flex min-w-0 items-center gap-2">
					<span className="shrink-0 font-medium">
						{row.status === "accepted" ? "Accepted" : style.label}
					</span>
					<span className="min-w-0 truncate text-muted-foreground">
						{row.message}
					</span>
				</p>
				<p className="flex min-w-0 items-center gap-2 text-muted-foreground text-xs">
					<span className="min-w-0 truncate">
						{row.explanation ? `“${row.explanation}” · ` : ""}
						{row.where}
					</span>
					{row.createdAt ? (
						<RelativeTime
							className="ml-auto shrink-0 tabular-nums"
							date={row.createdAt}
							withTitle
						/>
					) : null}
				</p>
			</div>
		</li>
	);
}

/**
 * Root only: the follow ups asked of this staff member (asked, written,
 * reviewed) with the latest ones. Answering and reviewing stay on the admin
 * home's activity list.
 */
export function StaffFollowupsPanel({
	followups,
}: {
	followups: StaffFollowups;
}) {
	return (
		<Panel>
			<PanelTitle
				actions={
					<Link
						className="text-muted-foreground text-sm hover:text-foreground"
						href="/admin#activity"
					>
						Open activity
					</Link>
				}
				hint="Only root sees this"
				title="Follow ups"
			/>
			<ul className="mt-3 flex flex-wrap gap-2">
				{STAFF_FOLLOWUP_STATES.map((s) => (
					<li
						className="inline-flex h-8 items-center gap-1.5 rounded-full bg-tint px-3 text-sm"
						key={s}
					>
						<span
							aria-hidden
							className="size-2 rounded-full"
							style={{ backgroundColor: chartVar(STATE_STYLE[s].color) }}
						/>
						{STATE_STYLE[s].label}
						<span className="font-medium tabular-nums">
							<Num value={followups.counts[s]} />
						</span>
					</li>
				))}
			</ul>
			{followups.rows.length === 0 ? (
				<p className="mt-3 text-muted-foreground text-sm">
					No follow ups have been asked of them.
				</p>
			) : (
				<ul className="mt-3 space-y-2">
					{followups.rows.map((row) => (
						<FollowupRow key={row.id} row={row} />
					))}
				</ul>
			)}
		</Panel>
	);
}
