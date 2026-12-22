// Admin XP reads for the staff console (#1164): the leaderboard of current
// staff and one staff member's summary with their ledger rows, newest first.
// Staff only (routes/admin/admin-xp.ts); players only ever see the badge.
import { staffRoleQuery } from "@hype/auth";
import {
	ADMIN_RANK_NAMES,
	ADMIN_XP_DAILY_CAP,
	ADMIN_XP_SOURCES,
	type AdminXpEventRow,
	type AdminXpSource,
	type AdminXpSourceTotal,
	type AdminXpSummary,
	adminLevelForXp,
	adminRankForLevel,
	adminXpForLevel,
} from "@hype/contracts/admin-xp";
import { AdminXpEventModel, mongoose, UserModel } from "@hype/db";

import { utcDayStart } from "./rules";

type ObjectId = mongoose.Types.ObjectId;

export const ADMIN_XP_PAGE_SIZE = 50;

interface StaffUser {
	_id: ObjectId;
	name?: string | null;
	steamId?: string | null;
}

export interface SourceRow {
	_id: { source: AdminXpSource; userId: ObjectId };
	count: number;
	today: number;
	xp: number;
}

const standingGrant = {
	$and: [
		{ $eq: ["$kind", "grant"] },
		{ $gt: ["$xp", 0] },
		{ $eq: [{ $ifNull: ["$revokedAt", null] }, null] },
	],
};

/**
 * Totals per staff member and source: xp sums every row (take-backs
 * included), count is the paid grants still standing.
 */
export async function sourceRows(
	userIds: ObjectId[],
	now: Date
): Promise<SourceRow[]> {
	if (userIds.length === 0) {
		return [];
	}
	const today = utcDayStart(now);
	const grantedToday = {
		$and: [{ $eq: ["$kind", "grant"] }, { $gte: ["$createdAt", today] }],
	};
	return await AdminXpEventModel.aggregate<SourceRow>([
		{ $match: { userId: { $in: userIds } } },
		{
			$group: {
				_id: { source: "$source", userId: "$userId" },
				count: { $sum: { $cond: [standingGrant, 1, 0] } },
				today: { $sum: { $cond: [grantedToday, "$xp", 0] } },
				xp: { $sum: "$xp" },
			},
		},
	]);
}

/** One staff member's source rows as totals, sources with rows only, in ADMIN_XP_SOURCES order. */
export function sourceTotals(rows: SourceRow[]): AdminXpSourceTotal[] {
	return ADMIN_XP_SOURCES.flatMap((source) => {
		const row = rows.find((r) => r._id.source === source);
		return row ? [{ count: row.count, source, xp: row.xp }] : [];
	});
}

export type AdminXpSummaryView = AdminXpSummary & {
	name: string;
	steamId: string | null;
};

/** A summary from one staff member's source rows. */
export function summarize(
	user: StaffUser,
	rows: SourceRow[]
): AdminXpSummaryView {
	const xp = rows.reduce((sum, r) => sum + r.xp, 0);
	const level = adminLevelForXp(xp);
	const rank = adminRankForLevel(level);
	return {
		bySource: sourceTotals(rows),
		level,
		name: user.name || user.steamId || String(user._id),
		nextLevelXp: adminXpForLevel(level + 1),
		rank,
		rankName: ADMIN_RANK_NAMES[rank],
		steamId: user.steamId ?? null,
		today: {
			cap: ADMIN_XP_DAILY_CAP,
			xp: rows.reduce((sum, r) => sum + r.today, 0),
		},
		userId: String(user._id),
		xp,
	};
}

/** Each user's summary, in the order given. */
export async function summariesOf(
	users: StaffUser[],
	now: Date
): Promise<AdminXpSummaryView[]> {
	const rows = await sourceRows(
		users.map((u) => u._id),
		now
	);
	return users.map((user) =>
		summarize(
			user,
			rows.filter((r) => String(r._id.userId) === String(user._id))
		)
	);
}

/** Every current staff member, most XP first (ties by name). */
export async function adminXpLeaderboard(
	now = new Date()
): Promise<AdminXpSummaryView[]> {
	const staff = await UserModel.find(
		{ role: staffRoleQuery() },
		{ name: 1, steamId: 1 }
	).lean<StaffUser[]>();
	const list = await summariesOf(staff, now);
	return list.sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
}

interface EventDoc {
	_id: ObjectId;
	createdAt: Date;
	kind: string;
	reason?: string | null;
	revokedAt?: Date | null;
	source: AdminXpSource;
	sourceId: string;
	where?: string | null;
	xp: number;
}

export function toEventRow(doc: EventDoc): AdminXpEventRow {
	return {
		createdAt: doc.createdAt.toISOString(),
		id: String(doc._id),
		reason: doc.reason ?? "",
		revoked: doc.kind === "grant" && Boolean(doc.revokedAt),
		source: doc.source,
		sourceId: doc.sourceId,
		where: doc.where || "Website",
		xp: doc.xp,
	};
}

/** Cursor: `<createdAt ms>_<id>` of the last row of the previous page. */
export function parseCursor(cursor: string | undefined) {
	const [ms, id] = (cursor ?? "").split("_");
	const at = Number(ms);
	if (!(id && Number.isFinite(at) && mongoose.Types.ObjectId.isValid(id))) {
		return null;
	}
	return { at: new Date(at), id: new mongoose.Types.ObjectId(id) };
}

export interface AdminXpDetail {
	events: AdminXpEventRow[];
	nextCursor?: string;
	summary: AdminXpSummaryView;
}

/**
 * One staff member's (or past staff member's) summary and ledger rows,
 * newest first. Null when the user does not exist.
 */
export async function adminXpOf(
	userId: string,
	{ cursor, now = new Date() }: { cursor?: string; now?: Date } = {}
): Promise<AdminXpDetail | null> {
	const user = await UserModel.findById(userId, {
		name: 1,
		steamId: 1,
	}).lean<StaffUser>();
	if (!user) {
		return null;
	}
	const after = parseCursor(cursor);
	const page = after
		? {
				$or: [
					{ createdAt: { $lt: after.at } },
					{ _id: { $lt: after.id }, createdAt: after.at },
				],
			}
		: {};
	const [summaries, docs] = await Promise.all([
		summariesOf([user], now),
		AdminXpEventModel.find({ userId: user._id, ...page })
			.sort({ createdAt: -1, _id: -1 })
			.limit(ADMIN_XP_PAGE_SIZE + 1)
			.lean<EventDoc[]>(),
	]);
	const rows = docs.slice(0, ADMIN_XP_PAGE_SIZE);
	const last = rows.at(-1);
	const more = docs.length > ADMIN_XP_PAGE_SIZE && last;
	return {
		events: rows.map(toEventRow),
		...(more
			? { nextCursor: `${more.createdAt.getTime()}_${String(more._id)}` }
			: {}),
		summary: summaries[0] ?? summarize(user, []),
	};
}
