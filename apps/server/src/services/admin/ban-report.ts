// Bans given from a player or content report (#2066): the Ban row keeps the
// report's number, and the report's page shows its bans.
import type {
	ReportBan,
	ReportedPlayer,
} from "@hype/contracts/admin-report-player";
import { BanModel, PlayerReportModel } from "@hype/db";
import { normalizeServers } from "@hype/db/lib/server-scope";

import { loadPeople } from "../support/people";
import { AdminError } from "./errors";
import { type UserRow, userRowsByIds } from "./users";

/** Most bans one report shows. */
const REPORT_BANS = 25;

/** The fields of a player row a report shows. */
export const reportedPlayerOf = (row: UserRow): ReportedPlayer => ({
	avatar: row.avatar,
	banned: row.banned,
	id: row.id,
	name: row.name,
	role: row.role,
	steamId: row.steamId,
});

/** 404 unless there is a report with this number. */
export async function assertReportExists(number: number): Promise<void> {
	if (!(await PlayerReportModel.exists({ number }))) {
		throw new AdminError(
			404,
			"REPORT_NOT_FOUND",
			`Report #${number} does not exist.`
		);
	}
}

/** The bans given from this report, newest first, lifted ones too. */
export async function bansOfReport(number: number): Promise<ReportBan[]> {
	const bans = await BanModel.find({ reportNumber: number })
		.sort({ createdAt: -1 })
		.limit(REPORT_BANS)
		.lean();
	const playerIds = bans.flatMap((b) => (b.userId ? [String(b.userId)] : []));
	const staffIds = bans.flatMap((b) =>
		b.bannedById ? [String(b.bannedById)] : []
	);
	const [rows, staff] = await Promise.all([
		userRowsByIds([...new Set(playerIds)]),
		loadPeople(staffIds),
	]);
	const players = new Map(rows.map((row) => [row.id, row]));
	return bans.map((b) => {
		const by = b.bannedById ? staff.get(String(b.bannedById)) : undefined;
		const player = b.userId ? players.get(String(b.userId)) : undefined;
		return {
			by: by ? { id: by.id, name: by.name } : null,
			createdAt: b.createdAt.toISOString(),
			expiresAt: b.permanent || !b.expiresAt ? null : b.expiresAt.toISOString(),
			id: String(b._id),
			permanent: b.permanent,
			player: player ? reportedPlayerOf(player) : null,
			reason: b.reason,
			revokedAt: b.revokedAt?.toISOString() ?? null,
			servers: normalizeServers(b.servers),
		};
	});
}
