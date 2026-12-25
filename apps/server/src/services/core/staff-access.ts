// Lowest role per staff feature (#498): the list and the built-in roles are
// `@hype/contracts/staff-access`, what the owner changed is in `staff_access`.
// Read by `requireAccess` (lib/http.ts) on every guarded request through a
// cache of `STAFF_ACCESS_CACHE_MS`: a save clears it here, the other API
// processes read again within that time. Saving is services/admin/staff-access.
import { hasRole } from "@hype/auth/role-rank";
import {
	accessRole,
	isStaffAccessKey,
	isStaffAccessRole,
	type SavedStaffAccess,
	STAFF_ACCESS_KEYS,
	type StaffAccessKey,
	type StaffAccessRole,
} from "@hype/contracts/staff-access";
import { StaffAccessModel } from "@hype/db";

export const STAFF_ACCESS_CACHE_MS = 5000;
const READ_MAX_MS = 3000;

let cache: { at: number; value: Promise<SavedStaffAccess> } | null = null;

/**
 * Saved roles by feature. A row for a feature that is not on the list, or
 * with a role that is not a staff role, does not count.
 */
export function savedFrom(
	rows: readonly { key: string; role: string }[]
): SavedStaffAccess {
	const saved: SavedStaffAccess = {};
	for (const { key, role } of rows) {
		if (isStaffAccessKey(key) && isStaffAccessRole(role)) {
			saved[key] = role;
		}
	}
	return saved;
}

/**
 * Access while the saved roles can't be read: owners only. The built-in role,
 * or the last one read, could be lower than the one the owner saved since.
 */
const ownersOnly = (): SavedStaffAccess =>
	Object.fromEntries(STAFF_ACCESS_KEYS.map((key) => [key, "root"]));

/** What the owner saved, past the cache. Throws when it can't be read. */
export async function readStaffAccess(): Promise<SavedStaffAccess> {
	const rows = await StaffAccessModel.find(
		{ key: { $in: STAFF_ACCESS_KEYS } },
		{ key: 1, role: 1 }
	)
		.maxTimeMS(READ_MAX_MS)
		.lean<{ key: string; role: string }[]>();
	return savedFrom(rows);
}

/**
 * What the owner saved, at most `STAFF_ACCESS_CACHE_MS` old. Never throws: a
 * failed read leaves every feature to owners until one works again.
 */
export async function savedStaffAccess(
	now = Date.now()
): Promise<SavedStaffAccess> {
	if (!cache || now - cache.at >= STAFF_ACCESS_CACHE_MS) {
		cache = { at: now, value: readStaffAccess() };
	}
	const mine = cache;
	try {
		return await mine.value;
	} catch {
		// The next request asks the database again.
		if (cache === mine) {
			cache = null;
		}
		return ownersOnly();
	}
}

export function clearStaffAccessCache(): void {
	cache = null;
}

/** Lowest role that may use a feature right now. */
export const requiredRole = async (
	key: StaffAccessKey
): Promise<StaffAccessRole> => accessRole(key, await savedStaffAccess());

/** For a check inside a handler; a whole route uses `requireAccess`. */
export const mayUse = async (
	role: string | null | undefined,
	key: StaffAccessKey
): Promise<boolean> =>
	// Players never pass, so their requests need no read.
	hasRole(role, "mod") && hasRole(role, await requiredRole(key));
