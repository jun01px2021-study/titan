// The header of the one Contracts page (#62): the Daily, Campaign and
// Bounties tabs, the page title and one plain line on what the open tab is.
// Each tab keeps at most two quiet links beside the title, so nothing else
// competes with the contracts above the fold.
import { buttonVariants } from "@hype/ui/components/button";
import {
	BookOpenIcon,
	BriefcaseIcon,
	CrosshairIcon,
	ListIcon,
	TargetIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { PageHeader } from "@/components/site/page-header";
import { SubNav } from "@/components/site/sub-nav";

import {
	CONTRACTS_TABS,
	type ContractsTab,
	DAILY_POOL_HREF,
	LAW_MODULES_HREF,
	TAB_HREF,
	TAB_LINE,
	TAB_TITLE,
} from "./hub-tabs";

/**
 * The tab bar. `dailies` is the daily tasks page (/dailies), which shows the
 * bar as a way into Contracts with no tab lit.
 */
export function ContractsTabs({ view }: { view: ContractsTab | "dailies" }) {
	return (
		<SubNav
			items={CONTRACTS_TABS.map((tab) => ({
				active: view === tab,
				href: TAB_HREF[tab],
				title: TAB_TITLE[tab],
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

/** The quiet links of each tab, beside the title. */
function TabLinks({ tab, pool }: { tab: ContractsTab; pool: boolean }) {
	if (tab === "daily") {
		return pool ? (
			<HeaderLink href={TAB_HREF.daily} icon={<TargetIcon />}>
				Your daily contracts
			</HeaderLink>
		) : (
			<HeaderLink href={DAILY_POOL_HREF} icon={<ListIcon />}>
				Daily pool
			</HeaderLink>
		);
	}
	if (tab === "campaign") {
		return (
			<HeaderLink href={LAW_MODULES_HREF} icon={<BookOpenIcon />}>
				LAW modules
			</HeaderLink>
		);
	}
	return (
		<>
			<HeaderLink href="/leaderboards/bounties" icon={<CrosshairIcon />}>
				Wanted players
			</HeaderLink>
			<HeaderLink href="/workshop/contracts" icon={<BriefcaseIcon />}>
				Player bounties
			</HeaderLink>
		</>
	);
}

/** The pool view of Daily says what the pool is instead of the tab line. */
const POOL_LINE =
	"Every daily contract that can drop while you play: one every 3 hours, up to 5 at a time.";

export function ContractsHeader({
	tab,
	pool = false,
}: {
	tab: ContractsTab;
	/** Daily's pool view (`?view=pool`). */
	pool?: boolean;
}) {
	return (
		<>
			<ContractsTabs view={tab} />
			<PageHeader
				actions={<TabLinks pool={pool} tab={tab} />}
				description={pool ? POOL_LINE : TAB_LINE[tab]}
				title={pool ? "Daily pool" : "Contracts"}
			/>
		</>
	);
}
