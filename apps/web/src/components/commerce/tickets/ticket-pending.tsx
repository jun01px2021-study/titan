import type {
	RewardTicketPending,
	RewardTicketPendingItem,
} from "@hype/contracts/reward-tickets";
import { Button } from "@hype/ui/components/button";
import { BugIcon, FlagIcon, HammerIcon, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { TicketsIcon } from "@/components/core/currency-icon";
import { RelativeTime } from "@/components/site/relative-time";
import { SectionTitle } from "@/components/site/section-title";
import { countLabel } from "@/lib/format";

const KINDS: Record<
	RewardTicketPendingItem["kind"],
	{ icon: LucideIcon; label: string }
> = {
	bug: { icon: BugIcon, label: "Bug report" },
	report: { icon: FlagIcon, label: "Report" },
	workshop: { icon: HammerIcon, label: "Workshop item" },
};

function PendingRow({ item }: { item: RewardTicketPendingItem }) {
	const { icon: Icon, label } = KINDS[item.kind];
	return (
		<li className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-tint">
			<Icon
				aria-hidden="true"
				className="size-5 shrink-0 text-muted-foreground"
			/>
			<div className="min-w-0 flex-1">
				<Link
					className="block truncate font-medium text-sm hover:underline"
					href={item.href as Route}
					title={item.title}
				>
					{item.title}
				</Link>
				<p className="flex flex-wrap gap-x-2 text-muted-foreground text-xs">
					<span>{label}</span>
					<RelativeTime date={item.createdAt} prefix="Sent" withTitle />
					{item.replied ? <span>Staff replied</span> : null}
				</p>
			</div>
			<span className="flex shrink-0 items-center gap-1.5 font-medium text-sm tabular-nums">
				<TicketsIcon />
				{countLabel(item.tickets, "ticket")}
			</span>
		</li>
	);
}

/** Reports and Workshop items staff have not decided on; nothing when none. */
export function TicketPending({ pending }: { pending: RewardTicketPending }) {
	const { items, tickets, total } = pending;
	if (total === 0) {
		return null;
	}
	return (
		<section aria-labelledby="pending-heading" className="space-y-3">
			<SectionTitle
				action={
					<>
						<Button
							nativeButton={false}
							render={<Link href={"/tickets" as Route} />}
							size="sm"
							variant="secondary"
						>
							Your reports
						</Button>
						<Button
							nativeButton={false}
							render={<Link href={"/workshop/mine" as Route} />}
							size="sm"
							variant="secondary"
						>
							Your items
						</Button>
					</>
				}
				hint={`Up to ${countLabel(tickets, "ticket")} if staff approve ${total === 1 ? "it" : `all ${total}`}.`}
				id="pending-heading"
			>
				Waiting for staff
			</SectionTitle>
			<ul className="rounded-xl bg-card p-1.5">
				{items.map((item) => (
					<PendingRow item={item} key={`${item.kind}-${item.id}`} />
				))}
			</ul>
		</section>
	);
}
