// The staff pages the console search finds that have no row in the menu
// (#1126, #1746). The rest of the search list: ./admin-search-index.ts.
import type { Role } from "@hype/auth/role-rank";
import {
	ActivityIcon,
	LayersIcon,
	type LucideIcon,
	PackagePlusIcon,
	PaletteIcon,
	PuzzleIcon,
	ReceiptIcon,
	ScrollTextIcon,
} from "lucide-react";

import {
	ITEM_PAGE_ROLES,
	NEW_ITEM_HREF,
} from "@/components/admin/items/item-pages";
import {
	ALL_SERVERS_HREF,
	ALL_SETTINGS_HREF,
} from "@/components/servers/admin/server-links";

import type { LocalEntry } from "./admin-search-match";
import { ADMIN_TAB_ENTRIES } from "./admin-tab-entries";

/**
 * Pages with no row of their own in the menu: they are opened from another
 * page. admin-search-index.test.ts fails when a page is in neither list.
 */
export const EXTRA_PAGES: (LocalEntry & {
	icon: LucideIcon;
	minRole: Role;
})[] = [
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
	{
		href: "/admin/staff/activity",
		icon: ActivityIcon,
		keywords: "page moderators actions bans mutes tickets hours last active",
		minRole: "root",
		sub: "People · what each staff member did in 7 or 30 days",
		title: "Staff activity",
	},
	{
		href: "/admin/servers/plugins/reload",
		icon: PuzzleIcon,
		keywords: "page restart refresh smx sourcemod phrases translations cfg",
		minRole: "admin",
		sub: "Servers · restart a plugin on running servers, without a map change",
		title: "Reload plugins",
	},
	{
		href: "/admin/servers/plugins/uploads",
		icon: PuzzleIcon,
		keywords: "page smx sourcemod added by hand versions",
		minRole: "mod",
		sub: "Servers · plugins added by hand and where each one runs",
		title: "Uploaded plugins",
	},
	{
		href: "/admin/servers/plugins/uploads/new",
		icon: PuzzleIcon,
		keywords: "page create add smx sourcemod file",
		minRole: "admin",
		sub: "Servers · add a plugin or its next version",
		title: "Upload a plugin",
	},
	{
		href: ALL_SERVERS_HREF,
		icon: LayersIcon,
		keywords: "page packs configs mode pack base template every server",
		minRole: "mod",
		sub: "Servers · the plugins every game server starts from",
		title: "All servers: plugins",
	},
	{
		href: ALL_SETTINGS_HREF,
		icon: LayersIcon,
		keywords: "page packs configs mode pack config cvar base template",
		minRole: "mod",
		sub: "Servers · the settings every game server starts from",
		title: "All servers: settings",
	},
	{
		href: "/admin/servers/themes/presets/new",
		icon: PaletteIcon,
		keywords: "page create add sky light fog weather customize mix",
		minRole: "admin",
		sub: "Servers · mix a map theme for every server",
		title: "New map theme preset",
	},
	...ADMIN_TAB_ENTRIES,
];
