import type { RewardTicketSummary } from "@hype/contracts/reward-tickets";
import { Button } from "@hype/ui/components/button";
import { BugIcon, FlagIcon, HammerIcon, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { TicketsIcon } from "@/components/core/currency-icon";
import { SectionTitle } from "@/components/site/section-title";
import { REPORT_PAGES } from "@/config/report-pages";
import { countLabel } from "@/lib/format";

type Settings = RewardTicketSummary["settings"];

const WAYS: {
	action: string;
	amount: (settings: Settings) => number;
	href: Route;
	icon: LucideIcon;
	title: string;
	when: string;
}[] = [
	{
		action: "Report a player",
		amount: (settings) => settings.perReport,
		href: REPORT_PAGES.player.path,
		icon: FlagIcon,
		title: "Report a rule breaker",
		when: "For each report of a player or cheater that staff approve.",
	},
	{
		action: "Report a bug",
		amount: (settings) => settings.perReport,
		href: REPORT_PAGES.bug.path,
		icon: BugIcon,
		title: "Find a bug",
		when: "For each bug report that staff approve.",
	},
	{
		action: "Submit an item",
		amount: (settings) => settings.perWorkshop,
		href: "/workshop/new" as Route,
		icon: HammerIcon,
		title: "Make a Workshop item",
		when: "For each item that staff accept into the game.",
	},
];

/** Every way to earn, with its tickets and the page where it starts. */
export function TicketEarn({ settings }: { settings: Settings }) {
	const ways = WAYS.filter((way) => way.amount(settings) > 0);
	if (ways.length === 0) {
		return null;
	}
	return (
		<section
			aria-labelledby="earn-heading"
			className="scroll-mt-20 space-y-3"
			id="earn"
		>
			<SectionTitle
				hint="If staff reverse an approval, its tickets are taken back."
				id="earn-heading"
			>
				Earn tickets
			</SectionTitle>
			<ul className="grid gap-3 md:grid-cols-3">
				{ways.map((way) => (
					<li
						className="flex flex-col gap-3 rounded-xl bg-card p-4"
						key={way.title}
					>
						<div className="flex items-center justify-between gap-2">
							<span className="grid size-10 place-items-center rounded-lg bg-tint">
								<way.icon aria-hidden="true" className="size-5" />
							</span>
							<span className="flex items-center gap-1.5 font-medium text-sm tabular-nums">
								<TicketsIcon />
								{countLabel(way.amount(settings), "ticket")}
							</span>
						</div>
						<div className="flex-1 space-y-1">
							<h3 className="font-medium">{way.title}</h3>
							<p className="text-muted-foreground text-sm">{way.when}</p>
						</div>
						<Button
							className="w-full"
							nativeButton={false}
							render={<Link href={way.href} />}
							variant="secondary"
						>
							{way.action}
						</Button>
					</li>
				))}
			</ul>
		</section>
	);
}
