// Admin XP badges (#1164) for profiles, the staff list and the game chat tag.
// Read from the ledger. Only current staff with XP above 0 get one: past XP
// stays in the ledger when someone leaves staff, but the badge is hidden.
import { hasRole, staffRoleQuery } from "@hype/auth";
import { type AdminBadge, adminBadgeForXp } from "@hype/contracts/admin-xp";
import { AdminXpEventModel, mongoose, UserModel } from "@hype/db";

import { sourceRows, sourceTotals } from "./summary";

export interface AdminBadgeOptions {
	/** Staff viewers also see the level number. */
	viewerIsStaff: boolean;
}

const { ObjectId } = mongoose.Types;

/** Ledger totals for some users (users without rows are left out). */
export async function adminXpTotals(
	userIds: mongoose.Types.ObjectId[]
): Promise<Map<string, number>> {
	if (userIds.length === 0) {
		return new Map();
	}
	const rows = await AdminXpEventModel.aggregate<{ _id: unknown; xp: number }>([
		{ $match: { userId: { $in: userIds } } },
		{ $group: { _id: "$userId", xp: { $sum: "$xp" } } },
	]);
	return new Map(rows.map((r) => [String(r._id), r.xp]));
}

/** Badges by user id, for current staff with XP above 0. */
export async function adminBadgesFor(
	userIds: string[],
	opts: AdminBadgeOptions
): Promise<Map<string, AdminBadge>> {
	const ids = [...new Set(userIds)].filter((id) => ObjectId.isValid(id));
	if (ids.length === 0) {
		return new Map();
	}
	const staff = await UserModel.find(
		{
			_id: { $in: ids.map((id) => new ObjectId(id)) },
			role: staffRoleQuery(),
		},
		{ _id: 1 }
	).lean<{ _id: mongoose.Types.ObjectId }[]>();
	const totals = await adminXpTotals(staff.map((u) => u._id));
	const badges = new Map<string, AdminBadge>();
	for (const [id, xp] of totals) {
		if (xp > 0) {
			badges.set(id, adminBadgeForXp(xp, opts));
		}
	}
	return badges;
}

/**
 * The badge on a public profile (#1203): rank, level, XP total and XP per
 * source (#1202, same totals as the staff console), shown to every viewer.
 * Null for players and for staff without XP above 0, so only current staff
 * with an admin XP track get one.
 */
export async function profileAdminBadge(
	userId: string,
	role: string | null | undefined
): Promise<AdminBadge | null> {
	if (!(hasRole(role, "mod") && ObjectId.isValid(userId))) {
		return null;
	}
	const rows = await sourceRows([new ObjectId(userId)], new Date());
	const xp = rows.reduce((sum, r) => sum + r.xp, 0);
	return xp > 0
		? {
				...adminBadgeForXp(xp, { viewerIsStaff: true }),
				bySource: sourceTotals(rows),
				xp,
			}
		: null;
}

/** Badges by SteamID64 (game servers), for current staff with XP above 0. */
export async function adminBadgesBySteamId(
	steamIds: string[],
	opts: AdminBadgeOptions
): Promise<Map<string, AdminBadge>> {
	const ids = [...new Set(steamIds)].filter(Boolean);
	if (ids.length === 0) {
		return new Map();
	}
	const staff = await UserModel.find(
		{ role: staffRoleQuery(), steamId: { $in: ids } },
		{ _id: 1, steamId: 1 }
	).lean<{ _id: mongoose.Types.ObjectId; steamId?: string | null }[]>();
	const totals = await adminXpTotals(staff.map((u) => u._id));
	const badges = new Map<string, AdminBadge>();
	for (const user of staff) {
		const xp = totals.get(String(user._id)) ?? 0;
		if (user.steamId && xp > 0) {
			badges.set(user.steamId, adminBadgeForXp(xp, opts));
		}
	}
	return badges;
}
