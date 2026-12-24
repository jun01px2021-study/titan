import { SlidersHorizontalIcon } from "lucide-react";

import { BALANCE_NAV_ITEM } from "@/components/servers/admin/balance/balance-nav";
import { HOSTS_NAV_ITEM } from "@/components/servers/admin/hosts/hosts-nav";
import { PLUGINS_NAV_ITEM } from "@/components/servers/admin/plugins/plugins-nav";
import { THEMES_NAV_ITEM } from "@/components/servers/admin/themes/themes-nav";
import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of mode packs and server configs, listed under Servers.
 * Plain data with no client code, so server components can read the nav too.
 */
export const CONFIGS_NAV_ITEM: AdminNavItem = {
	description:
		"Mode packs, plugins and settings for all servers, each pack and each server",
	href: "/admin/servers/configs",
	icon: SlidersHorizontalIcon,
	minRole: "mod",
	title: "Packs and configs",
};

/** Server setup pages after map pools: weapon lists, configs, plugins, map themes, machines. */
export const SETUP_NAV: AdminNavItem[] = [
	BALANCE_NAV_ITEM,
	CONFIGS_NAV_ITEM,
	PLUGINS_NAV_ITEM,
	THEMES_NAV_ITEM,
	HOSTS_NAV_ITEM,
];
