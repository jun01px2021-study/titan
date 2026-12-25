import { hasRole } from "@hype/auth/role-rank";
import {
	defaultFeatureFlags,
	type FeatureFlags,
} from "@hype/contracts/flag-registry";
import type { SavedStaffAccess } from "@hype/contracts/staff-access";

import { pageMinRole } from "./admin-access";
import { COMMUNITY_NAV } from "./admin-nav-groups/community";
import { CONTRACTS_NAV } from "./admin-nav-groups/contracts";
import { MAPS_NAV } from "./admin-nav-groups/maps";
import { MONEY_NAV } from "./admin-nav-groups/money";
import { NEWS_NAV } from "./admin-nav-groups/news";
import { OVERVIEW_NAV } from "./admin-nav-groups/overview";
import { PLAYERS_NAV } from "./admin-nav-groups/players";
import { SERVERS_NAV } from "./admin-nav-groups/servers";
import { SHOP_NAV } from "./admin-nav-groups/shop";
import { SUPPORT_NAV } from "./admin-nav-groups/support";
import { TEAM_NAV } from "./admin-nav-groups/team";
import type { AdminNavGroup } from "./admin-nav-types";

export type {
	AdminNavGroup,
	AdminNavItem,
	AdminQueueKey,
} from "./admin-nav-types";

/**
 * Staff console navigation, grouped by the job staff come to do. A page has
 * one name: `title` here is also its heading and its browser tab, and
 * `description` says in one line what the page does (admin-page-names.test.ts
 * checks both, and that no staff page is missing).
 */
export const adminNavGroups: AdminNavGroup[] = [
	OVERVIEW_NAV,
	PLAYERS_NAV,
	SUPPORT_NAV,
	COMMUNITY_NAV,
	NEWS_NAV,
	CONTRACTS_NAV,
	SERVERS_NAV,
	MAPS_NAV,
	SHOP_NAV,
	MONEY_NAV,
	TEAM_NAV,
];

/**
 * Groups and items the role may open with these feature flags (registry
 * defaults until they have loaded; empty groups dropped). `access` is what the
 * owner changed on /admin/staff/access (`me.staffAccess`).
 */
export function visibleAdminNavGroups(
	role: string | null | undefined,
	flags: FeatureFlags = defaultFeatureFlags(),
	access?: SavedStaffAccess
): AdminNavGroup[] {
	return adminNavGroups
		.map((g) => ({
			...g,
			items: g.items.filter(
				(i) =>
					hasRole(role, pageMinRole(i.href, i.minRole, access)) &&
					!(i.flag && !flags[i.flag])
			),
		}))
		.filter((g) => g.items.length > 0);
}
