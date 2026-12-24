// The header of the one Contracts page (#62): the quiet bar (Contracts, Daily,
// Campaign, Community, Team), the page title and one plain line on what the
// open tab is. "Contracts" is the four big tabs under the title (Market, Side
// Hustle, Elite, Guild; #1667); what stands on top of each says what it is, so
// they have no line here.
// Only the big tabs (two) and Daily (one, to the daily rewards) keep quiet
// links beside the title, so nothing else competes with the contracts above
// the fold.

import type { NewsSection } from "@hype/contracts/whats-new";
import { buttonVariants } from "@hype/ui/components/button";
import { BriefcaseIcon, CalendarCheckIcon, CrosshairIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { PageHeader } from "@/components/site/page-header";
import { SectionCount, TodoMark } from "@/components/site/section-count";
import { SubNav } from "@/components/site/sub-nav";

import {
	BAR_TABS,
	type HeaderTab,
	isBigTab,
	TAB_HREF,
	TAB_LINE,
	TAB_TITLE,
} from "./hub-tabs";

/** What is new or waits behind each tab (#1869): the trail from the sidebar. */
const TAB_NEWS: Partial<Record<HeaderTab, readonly NewsSection[]>> = {
	campaign: ["campaign"],
	// The daily rewards page has no tab: it opens from Daily.
	daily: ["daily", "dailies"],
	market: ["contract-market"],
};

/**
 * The tab bar. `dailies` is the daily tasks page (/dailies), which shows the
 * bar as a way into Contracts with no tab lit.
 */
export function ContractsTabs({ view }: { view: HeaderTab | "dailies" }) {
	return (
		<SubNav
			items={BAR_TABS.map((tab) => ({
				active: tab === "market" ? isBigTab(view) : view === tab,
				href: TAB_HREF[tab],
				title: (
					<>
						{tab === "market" ? "Contracts" : TAB_TITLE[tab]}
						<SectionCount sections={TAB_NEWS[tab] ?? []} />
					</>
				),
			}))}
			label="Contracts"
		/>
	);
}

const LINK = buttonVariants({ size: "sm", variant: "outline" });

function HeaderLink({
	href,
	icon,
	children,
}: {
	href: string;
	icon: ReactNode;
	children: ReactNode;
}) {
	return (
		<Link className={LINK} href={href as Route}>
			{icon}
			{children}
		</Link>
	);
}

/** The quiet links beside the title: the big tabs' and Daily's. */
function TabLinks({ tab }: { tab: HeaderTab }) {
	if (tab === "daily") {
		return (
			<HeaderLink href="/dailies" icon={<CalendarCheckIcon />}>
				Daily rewards
				<TodoMark kinds={["daily-reward", "weekly-reward"]} />
			</HeaderLink>
		);
	}
	if (!isBigTab(tab)) {
		return null;
	}
	return (
		<>
			<HeaderLink href="/leaderboards/bounties" icon={<CrosshairIcon />}>
				Wanted players
			</HeaderLink>
			<HeaderLink href="/workshop/contracts" icon={<BriefcaseIcon />}>
				Workshop contracts
			</HeaderLink>
		</>
	);
}

export function ContractsHeader({ tab }: { tab: HeaderTab }) {
	return (
		<>
			<ContractsTabs view={tab} />
			<PageHeader
				actions={<TabLinks tab={tab} />}
				description={isBigTab(tab) ? undefined : TAB_LINE[tab]}
				title="Contracts"
			/>
		</>
	);
}
