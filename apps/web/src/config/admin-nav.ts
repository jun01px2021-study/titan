import { hasRole } from "@hype/auth/role-rank";
import {
	defaultFeatureFlags,
	type FeatureFlags,
} from "@hype/contracts/flag-registry";
import {
	ActivityIcon,
	BellRingIcon,
	BookOpenIcon,
	CalendarIcon,
	CoinsIcon,
	CrownIcon,
	FileTextIcon,
	FlaskConicalIcon,
	GaugeIcon,
	GemIcon,
	GlobeIcon,
	ImageIcon,
	KeyRoundIcon,
	ListOrderedIcon,
	MailIcon,
	MapIcon,
	MapPlusIcon,
	MegaphoneIcon,
	MessagesSquareIcon,
	NewspaperIcon,
	PackageIcon,
	ReceiptIcon,
	RssIcon,
	ScaleIcon,
	ScrollTextIcon,
	ServerIcon,
	SettingsIcon,
	ShieldBanIcon,
	ShieldIcon,
	ShoppingCartIcon,
	SparklesIcon,
	SquarePenIcon,
	TagIcon,
	TagsIcon,
	TerminalIcon,
	TicketIcon,
	ToggleRightIcon,
	TruckIcon,
	UsersIcon,
} from "lucide-react";

import { APPLICATIONS_NAV_ITEM } from "@/components/admin/applications/applications-nav";
import { BAN_APPEALS_NAV_ITEM } from "@/components/admin/ban-appeals/ban-appeals-nav";
import { BOARD_NAV_ITEM } from "@/components/admin/board/board-nav";
import { BUG_REPORTS_NAV_ITEM } from "@/components/admin/bug-reports/bug-reports-nav";
import { PLAYER_ECONOMY_NAV_ITEMS } from "@/components/admin/commerce/player-economy-nav";
import { DAILY_QUOTES_NAV_ITEM } from "@/components/admin/daily-quotes/daily-quotes-nav";
import { MISSION_SUBMISSIONS_NAV_ITEM } from "@/components/admin/mission-submissions/mission-submissions-nav";
import { REPORTS_NAV_ITEM } from "@/components/admin/reports/reports-nav";
import { SPONSOR_LINES_NAV_ITEM } from "@/components/admin/sponsor-lines/sponsor-lines-nav";
import { SPONSORSHIPS_NAV_ITEM } from "@/components/admin/sponsorships/sponsorships-nav";
import { TRADE_BANS_NAV_ITEM } from "@/components/admin/trade-bans/trade-bans-nav";
import { WORKSHOP_REVIEWS_NAV_ITEM } from "@/components/admin/workshop-reviews/workshop-reviews-nav";
import { TRADE_CLOSES_NAV_ITEM } from "@/components/market/admin/trade-closes-nav";
import { SETUP_NAV } from "@/components/servers/admin/configs/configs-nav";
import { MAP_WEEK_NAV_ITEM } from "@/components/servers/admin/map-week/map-week-nav";
import { MISSION_POOLS_NAV_ITEM } from "@/components/servers/admin/mission-pools/mission-pools-nav";
import { TEMPLATES_NAV_ITEM } from "@/components/servers/admin/templates/templates-nav";

import { CONTRACTS_NAV } from "./admin-nav-contracts";
import type { AdminNavGroup } from "./admin-nav-types";

export type {
	AdminNavGroup,
	AdminNavItem,
	AdminQueueKey,
} from "./admin-nav-types";

/**
 * Staff console navigation (owned by the admin package). Grouped by what
 * staff look after: players, what players write, contracts, what Titan
 * announces, the game servers, money, support. Other packages may append their own pages.
 */
export const adminNavGroups: AdminNavGroup[] = [
	{
		icon: GaugeIcon,
		items: [
			{
				description: "What needs you now, and what staff did",
				href: "/admin",
				icon: GaugeIcon,
				minRole: "mod",
				title: "Activity",
			},
			BOARD_NAV_ITEM,
			{
				description: "Switch site features on and off",
				href: "/admin/flags",
				icon: ToggleRightIcon,
				// Mirrors the admin guard of /api/admin/flags.
				minRole: "admin",
				title: "Feature flags",
			},
		],
		tab: true,
		title: "Overview",
	},
	{
		icon: UsersIcon,
		items: [
			{
				description: "Search players, bans, balances",
				href: "/admin/users",
				icon: UsersIcon,
				minRole: "mod",
				title: "Players",
			},
			BAN_APPEALS_NAV_ITEM,
			{
				description: "Staff votes on long bans, appeals and unbans",
				href: "/admin/ban-reviews",
				icon: ScaleIcon,
				minRole: "mod",
				queue: "banReviews",
				title: "Ban reviews",
			},
			{
				description: "Addresses kept off the game servers",
				href: "/admin/ip-bans",
				icon: ShieldBanIcon,
				minRole: "mod",
				title: "IP bans",
			},
			TRADE_BANS_NAV_ITEM,
			{
				description: "Who has Titan+ now, since when and until when",
				href: "/admin/subscribers",
				icon: CrownIcon,
				minRole: "admin",
				title: "Subscribers",
			},
			{
				description: "Staff members, their roles and Team levels",
				href: "/admin/staff",
				icon: ShieldIcon,
				minRole: "mod",
				title: "Team",
			},
			{
				description: "Your @titan.tf address, forwarded to your own inbox",
				href: "/admin/email",
				icon: MailIcon,
				minRole: "admin",
				title: "Staff email",
			},
			{
				description: "Audit log of staff actions",
				href: "/admin/logs",
				icon: ScrollTextIcon,
				minRole: "admin",
				title: "Staff audit log",
			},
			{
				description: "Grant Titanium item variants",
				href: "/admin/titanium",
				icon: GemIcon,
				minRole: "admin",
				title: "Titanium",
			},
			{
				description: "Chemistry Set runs and grants",
				href: "/admin/chemistry",
				icon: FlaskConicalIcon,
				minRole: "admin",
				title: "Chemistry Sets",
			},
		],
		tab: true,
		title: "People",
	},
	{
		icon: MessagesSquareIcon,
		items: [
			{
				description: "Posts and comments: find, remove, restore",
				href: "/admin/posts",
				icon: SquarePenIcon,
				minRole: "mod",
				title: "Posts",
			},
			{
				description: "Threads, replies and categories",
				href: "/admin/forum",
				icon: MessagesSquareIcon,
				minRole: "mod",
				title: "Forum",
			},
			{
				description: "Forum tags: names, colours and order",
				href: "/admin/forum/tags",
				icon: TagsIcon,
				// Same role as the page and the tag endpoints.
				minRole: "admin",
				title: "Forum tags",
			},
			{
				description: "Review and manage community events",
				href: "/admin/events",
				icon: CalendarIcon,
				minRole: "mod",
				queue: "events",
				title: "Events",
			},
			{
				description: "When running events, passes and seasons end",
				href: "/admin/event-dates",
				icon: CalendarIcon,
				// Mirrors the admin guard of /api/admin/event-dates.
				minRole: "admin",
				title: "Event dates",
			},
			{
				description: "Halloween, Smissmas and the other big events of the year",
				href: "/admin/seasonal-events",
				icon: CalendarIcon,
				// Mirrors the admin guard of /api/admin/seasonal-events.
				minRole: "admin",
				title: "Seasonal events",
			},
			{
				description: "Players' screenshots for the We Are Titan wall",
				href: "/admin/gallery",
				icon: ImageIcon,
				minRole: "mod",
				queue: "gallerySubmissions",
				title: "Screenshots",
			},
			WORKSHOP_REVIEWS_NAV_ITEM,
		],
		tab: true,
		title: "Community",
	},
	CONTRACTS_NAV,
	{
		icon: MegaphoneIcon,
		items: [
			{
				description: "In-game news, blog posts and old patch notes",
				href: "/admin/news",
				icon: NewspaperIcon,
				minRole: "mod",
				title: "News",
			},
			{
				description: "Global and home page banners",
				href: "/admin/alerts",
				icon: BellRingIcon,
				minRole: "admin",
				title: "Alerts",
			},
			SPONSOR_LINES_NAV_ITEM,
			DAILY_QUOTES_NAV_ITEM,
			{
				description: "Post an embed to a Discord channel",
				href: "/admin/discord",
				icon: MegaphoneIcon,
				minRole: "mod",
				title: "Discord",
			},
			{
				description: "RSS feeds that news bots post to the feed",
				href: "/admin/feeds",
				icon: RssIcon,
				minRole: "admin",
				title: "News feeds",
			},
		],
		title: "Announcements",
	},
	{
		icon: ServerIcon,
		items: [
			{
				description: "Registry, plugin tokens and RCON",
				href: "/admin/servers",
				icon: ServerIcon,
				minRole: "admin",
				title: "Game servers",
			},
			TEMPLATES_NAV_ITEM,
			{
				description: "Map library and map requests from players",
				href: "/admin/servers/maps",
				icon: MapIcon,
				minRole: "mod",
				queue: "mapRequests",
				title: "Maps",
			},
			{
				description: "Named map rotations and the servers that play them",
				href: "/admin/servers/map-pools",
				icon: ListOrderedIcon,
				minRole: "mod",
				title: "Map pools",
			},
			{
				description: "Upload a map or take one from the Steam Workshop",
				href: "/admin/servers/map-adds",
				icon: MapPlusIcon,
				minRole: "mod",
				title: "Add maps",
			},
			MAP_WEEK_NAV_ITEM,
			MISSION_SUBMISSIONS_NAV_ITEM,
			MISSION_POOLS_NAV_ITEM,
			...SETUP_NAV,
			{
				description: "Chat commands shown on /commands",
				href: "/admin/servers/commands",
				icon: TerminalIcon,
				minRole: "mod",
				title: "Commands",
			},
			{
				description: "Seed requests and recent player connects",
				href: "/admin/servers/logs",
				icon: FileTextIcon,
				minRole: "mod",
				title: "Server logs",
			},
			{
				description: "The Titan build each game server reports",
				href: "/admin/servers/builds",
				icon: PackageIcon,
				minRole: "mod",
				title: "Builds",
			},
			{
				description: "Game API sync, trust tiers, suspensions, event audit",
				href: "/admin/servers/game-api",
				icon: ActivityIcon,
				minRole: "admin",
				title: "Game API",
			},
			{
				description: "Run RCON commands on game servers",
				href: "/admin/servers/rcon",
				icon: TerminalIcon,
				minRole: "admin",
				title: "RCON",
			},
			{
				description:
					"Discord webhooks, FastDL, Auto seed and the welcome boost",
				href: "/admin/servers/config",
				icon: SettingsIcon,
				minRole: "root",
				title: "General settings",
			},
			{
				description: "Required game patch version",
				href: "/admin/servers/version",
				icon: TagIcon,
				minRole: "root",
				title: "Version",
			},
		],
		title: "Servers",
	},
	{
		icon: CoinsIcon,
		items: [
			{
				description: "Coupons, grants and exchange stock",
				href: "/admin/commerce",
				icon: CoinsIcon,
				minRole: "admin",
				title: "Commerce",
			},
			{
				description: "Store items: edit, create, retire, put on sale",
				href: "/admin/items",
				icon: PackageIcon,
				// Same role as GET and PATCH /api/inventory/admin/items* and the
				// page (ITEM_PAGE_ROLES in components/admin/items/item-pages.ts).
				minRole: "admin",
				title: "Items",
			},
			{
				description: "Orders and donations by player",
				href: "/admin/commerce/orders",
				icon: ShoppingCartIcon,
				minRole: "admin",
				title: "Orders",
			},
			{
				description:
					"Any player's XP, credits, gems, coins and tickets, with CSV",
				href: "/admin/commerce/ledger",
				icon: ScrollTextIcon,
				// Same role as GET /api/admin/ledger/:id.
				minRole: "admin",
				title: "Ledger",
			},
			{
				description: "What all players hold and spend, by country",
				href: "/admin/commerce/economy",
				icon: GlobeIcon,
				// Same role as GET /api/admin/economy.
				minRole: "admin",
				title: "Whole economy",
			},
			TRADE_CLOSES_NAV_ITEM,
			{
				description: "Titan+ paid in TF2 keys through the trade bot",
				href: "/admin/commerce/key-payments",
				icon: KeyRoundIcon,
				minRole: "admin",
				title: "Key payments",
			},
			...PLAYER_ECONOMY_NAV_ITEMS,
			{
				description: "Supply Store goods, stock and deliveries",
				href: "/admin/supply",
				icon: TruckIcon,
				minRole: "admin",
				title: "Supply Store",
			},
			{
				description: "Daily contracts, the Contract market and battle passes",
				href: "/admin/progression",
				icon: SparklesIcon,
				minRole: "admin",
				title: "Progression",
			},
		],
		title: "Economy",
	},
	{
		icon: TicketIcon,
		items: [
			{
				description: "All support tickets",
				href: "/admin/support/tickets",
				icon: TicketIcon,
				minRole: "mod",
				queue: "tickets",
				title: "Tickets",
			},
			BUG_REPORTS_NAV_ITEM,
			REPORTS_NAV_ITEM,
			SPONSORSHIPS_NAV_ITEM,
			APPLICATIONS_NAV_ITEM,
			{
				description: "Review player help articles and topics",
				href: "/admin/support/help",
				icon: BookOpenIcon,
				minRole: "mod",
				queue: "helpArticles",
				title: "Help articles",
			},
			{
				description: "Sponsored server orders",
				href: "/admin/support/servers",
				icon: ServerIcon,
				minRole: "root",
				title: "Sponsored servers",
			},
			{
				description: "Sponsored server invoices",
				href: "/admin/support/invoices",
				icon: ReceiptIcon,
				minRole: "root",
				title: "Invoices",
			},
		],
		tab: true,
		title: "Support",
	},
];

/**
 * Groups and items the role may open with these feature flags (registry
 * defaults until they have loaded; empty groups dropped).
 */
export function visibleAdminNavGroups(
	role: string | null | undefined,
	flags: FeatureFlags = defaultFeatureFlags()
): AdminNavGroup[] {
	return adminNavGroups
		.map((g) => ({
			...g,
			items: g.items.filter(
				(i) => hasRole(role, i.minRole) && !(i.flag && !flags[i.flag])
			),
		}))
		.filter((g) => g.items.length > 0);
}
