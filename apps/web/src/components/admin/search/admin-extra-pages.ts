// The staff pages the menu does not list, for the console search
// (admin-search-index.ts).
import type { Role } from "@hype/auth/role-rank";
import {
	type LucideIcon,
	PackagePlusIcon,
	PuzzleIcon,
	ReceiptIcon,
	ScrollTextIcon,
} from "lucide-react";

import {
	ITEM_PAGE_ROLES,
	NEW_ITEM_HREF,
} from "@/components/admin/items/item-pages";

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
	...ADMIN_TAB_ENTRIES,
];
