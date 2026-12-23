// What the console search finds without asking the server (#1126): every
// staff page the viewer may open (config/admin-nav.ts) and the admin
// settings, each with the #anchor of its row so the search can jump
// straight to it and light it up (lib/reveal-anchor.ts).
import { hasRole, type Role } from "@hype/auth/role-rank";
import {
	FEATURE_FLAG_KEYS,
	FEATURE_FLAGS,
	type FeatureFlags,
} from "@hype/contracts/flag-registry";
import {
	BellRingIcon,
	CalendarClockIcon,
	CoinsIcon,
	type LucideIcon,
	MegaphoneIcon,
	PackageCheckIcon,
	PackagePlusIcon,
	ReceiptIcon,
	ScaleIcon,
	ScrollTextIcon,
	ServerCogIcon,
	TagIcon,
	TicketIcon,
	ToggleRightIcon,
	TruckIcon,
} from "lucide-react";

import {
	ITEM_PAGE_ROLES,
	NEW_ITEM_HREF,
} from "@/components/admin/items/item-pages";
import { visibleAdminNavGroups } from "@/config/admin-nav";

import type { LocalEntry } from "./admin-search-match";
import { ADMIN_TAB_ENTRIES } from "./admin-tab-entries";

export interface ConsoleEntry extends LocalEntry {
	icon: LucideIcon;
}

/** The id of a feature flag's row on /admin/flags. */
export const flagAnchor = (key: string): string => `flag-${key}`;

interface AdminSetting {
	anchor: string;
	icon: LucideIcon;
	keywords: string;
	minRole: Role;
	page: string;
	sub: string;
	title: string;
}

/**
 * Pages with no row of their own in the menu: they are opened from another
 * page. admin-search-index.test.ts fails when a page is in neither list.
 */
const EXTRA_PAGES: (ConsoleEntry & { minRole: Role })[] = [
	{
		href: NEW_ITEM_HREF,
		icon: PackagePlusIcon,
		keywords: "page create add store",
		minRole: ITEM_PAGE_ROLES.create,
		sub: "Economy · add an item to the store",
		title: "New item",
	},
	{
		href: "/admin/commerce/economy/ledger",
		icon: ScrollTextIcon,
		keywords: "page all players entries money",
		minRole: "admin",
		sub: "Economy · every player's ledger entries in one list",
		title: "Economy ledger",
	},
	{
		href: "/admin/support/invoices/new",
		icon: ReceiptIcon,
		keywords: "page create add bill sponsored server",
		minRole: "root",
		sub: "Support · bill a sponsored server",
		title: "New invoice",
	},
	...ADMIN_TAB_ENTRIES,
];

/** Settings drawn by their own forms, with the id of the field to land on. */
const FORM_SETTINGS: AdminSetting[] = [
	{
		anchor: "global-title",
		icon: BellRingIcon,
		keywords: "alert banner notice pill right column every page",
		minRole: "admin",
		page: "/admin/alerts",
		sub: "Alerts · the card shown on every page",
		title: "Global alert",
	},
	{
		anchor: "home-title",
		icon: BellRingIcon,
		keywords: "alert banner notice home page",
		minRole: "admin",
		page: "/admin/alerts",
		sub: "Alerts · the second card on the home page",
		title: "Home alert",
	},
	{
		anchor: "promo-renown",
		icon: BellRingIcon,
		keywords: "promotion cross promo renown switch",
		minRole: "admin",
		page: "/admin/alerts",
		sub: "Alerts · cross-promotion switch",
		title: "Renown promotion",
	},
	{
		anchor: "dc-channel",
		icon: MegaphoneIcon,
		keywords: "discord announce announcement webhook embed post",
		minRole: "mod",
		page: "/admin/discord",
		sub: "Discord · post an announcement",
		title: "Discord announcement",
	},
	{
		anchor: "dc-title",
		icon: MegaphoneIcon,
		keywords: "discord announcement heading",
		minRole: "mod",
		page: "/admin/discord",
		sub: "Discord · part of the announcement",
		title: "Discord announcement title",
	},
	{
		anchor: "dc-color",
		icon: MegaphoneIcon,
		keywords: "discord embed colour bar",
		minRole: "mod",
		page: "/admin/discord",
		sub: "Discord · part of the announcement",
		title: "Discord announcement colour",
	},
	{
		anchor: "event-dates",
		icon: CalendarClockIcon,
		keywords: "end extend season pass battle pass event deadline",
		minRole: "admin",
		page: "/admin/event-dates",
		sub: "Event dates · move when something ends",
		title: "Running events, passes and seasons",
	},
	{
		anchor: "tickets-perReport",
		icon: TicketIcon,
		keywords: "reward earn approved",
		minRole: "admin",
		page: "/admin/commerce/tickets",
		sub: "Reward tickets · what a report pays",
		title: "Tickets per approved report",
	},
	{
		anchor: "tickets-perWorkshop",
		icon: TicketIcon,
		keywords: "reward earn accepted",
		minRole: "admin",
		page: "/admin/commerce/tickets",
		sub: "Reward tickets · what an item pays",
		title: "Tickets per accepted workshop item",
	},
	{
		anchor: "tickets-redeemCost",
		icon: TicketIcon,
		keywords: "cost price redeem titan plus",
		minRole: "admin",
		page: "/admin/commerce/tickets",
		sub: "Reward tickets · what one redemption costs",
		title: "Titan+ price in tickets",
	},
	{
		anchor: "tickets-redeemDays",
		icon: TicketIcon,
		keywords: "redeem titan plus length",
		minRole: "admin",
		page: "/admin/commerce/tickets",
		sub: "Reward tickets · what one redemption gives",
		title: "Titan+ days per redemption",
	},
	{
		anchor: "withdrawals-minLevel",
		icon: PackageCheckIcon,
		keywords: "lowest minimum rank",
		minRole: "admin",
		page: "/admin/commerce/withdrawals",
		sub: "Withdrawals · what a player needs",
		title: "Withdrawals: level",
	},
	{
		anchor: "withdrawals-minPlayHours",
		icon: PackageCheckIcon,
		keywords: "playtime time servers",
		minRole: "admin",
		page: "/admin/commerce/withdrawals",
		sub: "Withdrawals · what a player needs",
		title: "Withdrawals: hours played",
	},
	{
		anchor: "withdrawals-minAccountDays",
		icon: PackageCheckIcon,
		keywords: "age days joined new",
		minRole: "admin",
		page: "/admin/commerce/withdrawals",
		sub: "Withdrawals · what a player needs",
		title: "Withdrawals: account age",
	},
	{
		anchor: "withdrawals-dailyRefined",
		icon: PackageCheckIcon,
		keywords: "refined metal per day",
		minRole: "admin",
		page: "/admin/commerce/withdrawals",
		sub: "Withdrawals · refined per player per day",
		title: "Withdrawals: daily limit",
	},
	{
		anchor: "withdrawals-dailyPerLevel",
		icon: PackageCheckIcon,
		keywords: "refined metal per day grow",
		minRole: "admin",
		page: "/admin/commerce/withdrawals",
		sub: "Withdrawals · how the limit grows",
		title: "Withdrawals: extra per level",
	},
	{
		anchor: "withdrawals-dailyMax",
		icon: PackageCheckIcon,
		keywords: "refined metal per day maximum cap",
		minRole: "admin",
		page: "/admin/commerce/withdrawals",
		sub: "Withdrawals · the most per player per day",
		title: "Withdrawals: highest daily limit",
	},
	{
		anchor: "ban-reviews-percent",
		icon: ScaleIcon,
		keywords: "quorum share staff",
		minRole: "root",
		page: "/admin/ban-reviews",
		sub: "Vote rules · share of the voters one side needs",
		title: "Ban review: votes needed",
	},
	{
		anchor: "ban-reviews-minimum",
		icon: ScaleIcon,
		keywords: "quorum fewest",
		minRole: "root",
		page: "/admin/ban-reviews",
		sub: "Vote rules · fewest votes a side needs",
		title: "Ban review: minimum votes",
	},
	{
		anchor: "ban-reviews-reviewMinDays",
		icon: ScaleIcon,
		keywords: "length long bans",
		minRole: "root",
		page: "/admin/ban-reviews",
		sub: "Vote rules · website bans this long go to a vote",
		title: "Ban review: vote on bans from",
	},
	{
		anchor: "strikes-limit",
		icon: ScaleIcon,
		keywords: "strike warning three limit permanent",
		minRole: "root",
		page: "/admin/ban-reviews",
		sub: "Strike rules · how many strikes mean a permanent ban",
		title: "Strikes: limit",
	},
	{
		anchor: "strikes-autoBan",
		icon: ScaleIcon,
		keywords: "strike automatic permanent switch",
		minRole: "root",
		page: "/admin/ban-reviews",
		sub: "Strike rules · ban by itself at the limit",
		title: "Strikes: automatic ban",
	},
	{
		anchor: "cfg-siteUrl",
		icon: ServerCogIcon,
		keywords: "links address domain",
		minRole: "root",
		page: "/admin/servers/config",
		sub: "Server config · used in Discord links",
		title: "Site URL",
	},
	{
		anchor: "cfg-fastDlBaseUrl",
		icon: ServerCogIcon,
		keywords: "map download fast bsp",
		minRole: "root",
		page: "/admin/servers/config",
		sub: "Server config · where maps are downloaded from",
		title: "FastDL base URL",
	},
	{
		anchor: "cfg-seedRoleId",
		icon: ServerCogIcon,
		keywords: "discord ping role looking for players",
		minRole: "root",
		page: "/admin/servers/config",
		sub: "Server config · Discord role pinged on seed requests",
		title: "Seed role id",
	},
	{
		anchor: "cfg-seedWebhookUrl",
		icon: ServerCogIcon,
		keywords: "discord looking for players",
		minRole: "root",
		page: "/admin/servers/config",
		sub: "Server config · Discord channel for seed requests",
		title: "Seed webhook",
	},
	{
		anchor: "cfg-mapRequestWebhookUrl",
		icon: ServerCogIcon,
		keywords: "discord maps",
		minRole: "root",
		page: "/admin/servers/config",
		sub: "Server config · Discord channel for map requests",
		title: "Map request webhook",
	},
	{
		anchor: "cfg-patchWebhookUrl",
		icon: ServerCogIcon,
		keywords: "discord server builds updates",
		minRole: "root",
		page: "/admin/servers/config",
		sub: "Server config · Discord channel for new server builds",
		title: "Patch announcement webhook",
	},
	{
		anchor: "v-required",
		icon: TagIcon,
		keywords: "force update optional patch build plugin",
		minRole: "root",
		page: "/admin/servers/version",
		sub: "Version · make servers take the new build",
		title: "Force update",
	},
	{
		anchor: "v-announce",
		icon: TagIcon,
		keywords: "new patch discord post build",
		minRole: "root",
		page: "/admin/servers/version",
		sub: "Version · post each new patch on Discord",
		title: "Announce new patches",
	},
	{
		anchor: "rotation-enabled",
		icon: TruckIcon,
		keywords: "daily drop rotation on off switch",
		minRole: "admin",
		page: "/admin/supply/rotation",
		sub: "Supply Store · rare items added every day",
		title: "Daily drop",
	},
	{
		anchor: "rotation-minCount",
		icon: TruckIcon,
		keywords: "daily drop rotation minimum",
		minRole: "admin",
		page: "/admin/supply/rotation",
		sub: "Supply Store · daily drop",
		title: "Daily drop: fewest items",
	},
	{
		anchor: "rotation-maxCount",
		icon: TruckIcon,
		keywords: "daily drop rotation maximum",
		minRole: "admin",
		page: "/admin/supply/rotation",
		sub: "Supply Store · daily drop",
		title: "Daily drop: most items",
	},
	{
		anchor: "rotation-markupPercent",
		icon: TruckIcon,
		keywords: "daily drop price market percent",
		minRole: "admin",
		page: "/admin/supply/rotation",
		sub: "Supply Store · on top of the market price",
		title: "Daily drop: markup",
	},
	{
		anchor: "rotation-perPlayerLimit",
		icon: TruckIcon,
		keywords: "daily drop limit buy",
		minRole: "admin",
		page: "/admin/supply/rotation",
		sub: "Supply Store · how many one player may buy",
		title: "Daily drop: per player",
	},
	{
		anchor: "commerce-grant",
		icon: CoinsIcon,
		keywords: "give grant titan plus gems credits giveaway balance",
		minRole: "root",
		page: "/admin/commerce",
		sub: "Commerce · Titan+, gems or credits",
		title: "Give to a player",
	},
	{
		anchor: "commerce-promo",
		icon: CoinsIcon,
		keywords: "coupon code discount create",
		minRole: "root",
		page: "/admin/commerce",
		sub: "Commerce · a new code players can redeem",
		title: "Add promo code",
	},
	{
		anchor: "commerce-stock",
		icon: CoinsIcon,
		keywords: "exchange amount units",
		minRole: "admin",
		page: "/admin/commerce",
		sub: "Commerce · how many of each item are left",
		title: "Exchange stock",
	},
	{
		anchor: "commerce-deals",
		icon: CoinsIcon,
		keywords: "daily deal sale discount shop",
		minRole: "root",
		page: "/admin/commerce",
		sub: "Commerce · what is on sale in the shop today",
		title: "Daily shop deals",
	},
	{
		anchor: "commerce-codes",
		icon: CoinsIcon,
		keywords: "coupon code list switch off",
		minRole: "admin",
		page: "/admin/commerce",
		sub: "Commerce · every code, with search",
		title: "Promo codes",
	},
];

const CLAUSE_END = /[:.]/u;

/** The first clause of a flag's description: what it switches. */
const flagSummary = (text: string): string => text.split(CLAUSE_END)[0] ?? text;

/** Every admin setting the viewer's role may change, each with its #anchor. */
export function settingEntries(
	role: string | null | undefined
): ConsoleEntry[] {
	const forms = FORM_SETTINGS.filter((s) => hasRole(role, s.minRole)).map(
		(s) => ({
			href: `${s.page}#${s.anchor}`,
			icon: s.icon,
			keywords: `setting ${s.keywords}`,
			sub: s.sub,
			title: s.title,
		})
	);
	const flagRows = hasRole(role, "admin")
		? FEATURE_FLAG_KEYS.map((key) => ({
				href: `/admin/flags#${flagAnchor(key)}`,
				icon: ToggleRightIcon,
				keywords: `setting feature flag switch ${FEATURE_FLAGS[key].description}`,
				sub: `Feature flag · ${flagSummary(FEATURE_FLAGS[key].description)}`,
				title: key,
			}))
		: [];
	return [...forms, ...flagRows];
}

/** Every page and setting the viewer's role may open, pages first. */
export function consoleEntries(
	role: string | null | undefined,
	flags: FeatureFlags
): ConsoleEntry[] {
	const pages = visibleAdminNavGroups(role, flags).flatMap((group) =>
		group.items.map((item) => ({
			href: item.href as string,
			icon: item.icon,
			keywords: "page",
			sub: [group.title, item.description].filter(Boolean).join(" · "),
			title: item.title,
		}))
	);
	const extra = EXTRA_PAGES.filter((page) => hasRole(role, page.minRole)).map(
		({ minRole: _minRole, ...page }) => page
	);
	return [...pages, ...extra, ...settingEntries(role)];
}
