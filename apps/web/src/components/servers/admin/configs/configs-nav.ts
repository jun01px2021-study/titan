import { BALANCE_NAV_ITEM } from "@/components/servers/admin/balance/balance-nav";
import { HOSTS_NAV_ITEM } from "@/components/servers/admin/hosts/hosts-nav";
import { PLUGINS_NAV_ITEM } from "@/components/servers/admin/plugins/plugins-nav";
import { THEMES_NAV_ITEM } from "@/components/servers/admin/themes/themes-nav";
import type { AdminNavItem } from "@/config/admin-nav";

/** Server setup pages after the pools: weapon lists, plugins, map themes, machines. */
export const SETUP_NAV: AdminNavItem[] = [
	BALANCE_NAV_ITEM,
	PLUGINS_NAV_ITEM,
	THEMES_NAV_ITEM,
	HOSTS_NAV_ITEM,
];
