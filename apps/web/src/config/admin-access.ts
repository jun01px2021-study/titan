// The staff console and the roles the owner changes on /admin/staff/access
// (#498): the menu, the search, the page guards and the buttons ask here for
// the features of `@hype/contracts/staff-access`. What the owner saved comes
// with the account (`me.staffAccess`); the API enforces the same roles.
import { hasRole, type Role } from "@hype/auth/role-rank";
import {
	accessRole,
	type SavedStaffAccess,
	STAFF_ACCESS,
	STAFF_ACCESS_KEYS,
	type StaffAccessKey,
} from "@hype/contracts/staff-access";

import { roleOf } from "@/lib/staff-role";
import type { Me } from "@/lib/types";

/** Pages that are one feature: they open with its role. */
const FEATURE_OF_PAGE: ReadonlyMap<string, StaffAccessKey> = new Map(
	STAFF_ACCESS_KEYS.flatMap((key): [string, StaffAccessKey][] => {
		const { page, pageOpensWithIt } = STAFF_ACCESS[key];
		return page && pageOpensWithIt ? [[page, key]] : [];
	})
);

/** Lowest role that opens `page`: the feature's one, or `minRole` elsewhere. */
export function pageMinRole(
	page: string,
	minRole: Role,
	saved?: SavedStaffAccess | null
): Role {
	const key = FEATURE_OF_PAGE.get(page);
	return key ? accessRole(key, saved) : minRole;
}

/** Whether the viewer may use a feature, for the buttons and links to it. */
export const canUse = (
	me: Me | null | undefined,
	key: StaffAccessKey
): boolean => hasRole(roleOf(me), accessRole(key, me?.staffAccess));
