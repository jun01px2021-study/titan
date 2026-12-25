import {
	BriefcaseIcon,
	CalendarCheckIcon,
	CalendarClockIcon,
	FlagIcon,
	HandshakeIcon,
	HeartHandshakeIcon,
	LayersIcon,
	ScrollIcon,
	SparklesIcon,
	StoreIcon,
	TargetIcon,
	UnfoldHorizontalIcon,
} from "lucide-react";

import { STORMS_NAV_ITEM } from "@/components/admin/storms/storms-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/**
 * Every kind of contract, and what runs for a season. The icons are those of
 * the site menu's own Contracts rows.
 */
export const CONTRACTS_NAV: AdminNavGroup = {
	icon: ScrollIcon,
	items: [
		{
			description: "Add, edit and switch off daily contracts",
			href: "/admin/progression/daily-pool",
			icon: CalendarCheckIcon,
			keywords: "daily contract pool",
			minRole: "mod",
			title: "Daily contracts",
		},
		{
			description: "Contracts on offer, their tasks and ranks, and restocking",
			href: "/admin/progression/contract-market",
			icon: StoreIcon,
			keywords: "progression restock ranks tasks",
			// Same role as the contract endpoints behind it.
			minRole: "admin",
			title: "Contract market",
		},
		{
			description: "Make campaigns and their contracts for events",
			href: "/admin/campaigns",
			icon: FlagIcon,
			keywords: "campaign challenge factory event code",
			minRole: "mod",
			title: "Campaigns",
		},
		{
			description: "Battle passes, season names, bosses, goals and ends",
			href: "/admin/progression",
			icon: SparklesIcon,
			keywords: "progression battle pass season name boss goal",
			minRole: "admin",
			title: "Passes and seasons",
		},
		{
			description: "Move the end of an event, pass or season",
			href: "/admin/event-dates",
			icon: CalendarClockIcon,
			keywords: "end dates event dates",
			// Mirrors the admin guard of /api/admin/event-dates.
			minRole: "admin",
			title: "Event and season dates",
		},
		STORMS_NAV_ITEM,
		{
			description: "This week's goal and the numbers behind it",
			href: "/admin/progression/community-goal",
			icon: TargetIcon,
			minRole: "admin",
			title: "Community goal",
		},
		{
			description: "Start and end a tug of war scored by XP",
			href: "/admin/black-vs-white",
			icon: UnfoldHorizontalIcon,
			keywords: "tug of war rope sides event",
			minRole: "admin",
			title: "Black vs White",
		},
		{
			description: "Review paid contracts players designed",
			href: "/admin/progression/player-bounties",
			icon: BriefcaseIcon,
			keywords: "player contracts",
			minRole: "mod",
			title: "Player bounties",
		},
		{
			description: "Review daily contracts that sponsors pay for",
			href: "/admin/progression/sponsored-quests",
			icon: HeartHandshakeIcon,
			keywords: "sponsor daily contract credits",
			minRole: "mod",
			title: "Sponsored quests",
		},
		{
			description: "Hire jobs on the Idle server, and the fee",
			href: "/admin/progression/hire",
			icon: HandshakeIcon,
			minRole: "mod",
			title: "Player hire",
		},
		{
			description: "Remove bad cards players made",
			href: "/admin/progression/challenge-cards",
			icon: LayersIcon,
			minRole: "mod",
			title: "Challenge cards",
		},
	],
	title: "Contracts and seasons",
};
