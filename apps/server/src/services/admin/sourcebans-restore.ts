// Puts the SourceBans bans back that one unsigned write lifted on 14 Dec 2026
// (#600). ./sourcebans-restore-plan.ts decides which; this loads its facts,
// backs the rows up and writes. Run with
// apps/server/src/scripts/restore-sourcebans-bans.ts.
//
// Every ban row and every user it touches is saved to
// `data_migration_backups` first. A ban is only written while it still has the
// `revokedAt` the plan read, so a second run, or a staff action in between,
// changes nothing. `Ban` has no field for who restored it, so each restore
// writes a row in the staff log (/admin/logs) in the same transaction.
import { hasRole } from "@hype/auth/role-rank";
import {
	AccountModel,
	BanModel,
	BanReviewModel,
	DeviceSessionModel,
	mongoose,
	RoleGrantModel,
	ServerLogModel,
	SessionModel,
	SupportTicketModel,
	UserModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { allServersFilter } from "@hype/db/lib/server-scope";
import { withTransaction } from "@hype/db/lib/tx";

import { logEvent } from "../../lib/request-log";
import { isGrantActive, roleFromFlags } from "../core/roles";
import { bumpRevs, revFromDate } from "../game/core/revs";
import { BAN_APPEAL_CATEGORY } from "../support/tickets";
import { mirrorActiveBan } from "./ban-lift";
import {
	archiveSteamId,
	type CurrentBan,
	EXPECTED,
	inForceRows,
	LIFT_FROM,
	LIFT_TO,
	type PlanRow,
	planRestore,
	refusals,
} from "./sourcebans-restore-plan";
import { queueStaffRefresh } from "./staff-sync";

type ObjectId = mongoose.Types.ObjectId;

export const RESTORE_ID = "sourcebans-restore-600";
const ACTOR = "SourceBans restore";
const WHY =
	"the lift of 14 Dec 2026 had no staff name and was not an approved amnesty; restored on the owner's decision of 19 Dec 2026 (#600)";

interface Backup {
	_id: string;
	before: Record<string, unknown>;
	coll: "ban" | "user";
	docId: ObjectId;
	migration: string;
}

interface UserRow {
	_id: ObjectId;
	banExpires?: Date | null;
	banned?: boolean | null;
	banReason?: string | null;
	role?: string | null;
	steamId?: string | null;
}

/** Players with a linked Discord account, and signed in since the lift. */
export interface Reach {
	discord: number;
	players: number;
	signedIn: number;
}

export interface RestoreSummary {
	/** Appeal tickets opened since the lift by players in the plan, for a human. */
	appealTickets: number[];
	/** Bans that changed between the plan and the write; left alone. */
	changedMeanwhile: number;
	/** Fields of the bans to restore that differ from the copy now. */
	differs: { expiry: number; moderator: number; reason: number; start: number };
	/** Bans the same write lifted that are still lifted, SourceBans or not. */
	liftedInWindow: number;
	/** Every player in the plan, and those whose ban goes back. */
	reach: { plan: Reach; restore: Reach };
	/** Non-empty: nothing was or will be written. */
	refused: string[];
	restored: number;
	rows: PlanRow[];
}

const backups = () =>
	mongoose.connection.collection<Backup>("data_migration_backups");

async function loadArchive() {
	const db = mongoose.connection;
	const [admins, rows] = await Promise.all([
		db
			.collection("legacy_bans_admins")
			.find({}, { projection: { aid: 1, authid: 1 } })
			.toArray(),
		db.collection("legacy_bans_bans").find({}).toArray(),
	]);
	const steamIds = new Map<number, string>();
	for (const admin of admins) {
		const steamId = archiveSteamId(admin.authid);
		if (steamId) {
			steamIds.set(Number(admin.aid), steamId);
		}
	}
	return inForceRows(rows, steamIds);
}

/** SteamID64s of `steamIds` that hold a staff role on the site or by a grant. */
async function loadStaff(
	steamIds: string[],
	users: readonly UserRow[],
	now: Date
): Promise<Set<string>> {
	const grants = await RoleGrantModel.find(
		{ steamId: { $in: steamIds } },
		{ expiresAt: 1, flags: 1, steamId: 1 }
	).lean();
	const staff = new Set<string>();
	for (const user of users) {
		if (user.steamId && hasRole(user.role, "mod")) {
			staff.add(user.steamId);
		}
	}
	for (const grant of grants) {
		if (
			isGrantActive(grant, now) &&
			hasRole(roleFromFlags(grant.flags), "mod")
		) {
			staff.add(grant.steamId);
		}
	}
	return staff;
}

async function loadGrantedAppeals(
	steamIds: string[],
	players: readonly UserRow[]
) {
	const steamOf = new Map(players.map((u) => [String(u._id), u.steamId]));
	const reviews = await BanReviewModel.find(
		{
			$or: [
				{ steamId: { $in: steamIds } },
				{ userId: { $in: players.map((u) => u._id) } },
			],
			outcome: "lifted",
		},
		{ decidedAt: 1, openedAt: 1, steamId: 1, userId: 1 }
	).lean();
	return reviews.flatMap((r) => {
		const steamId = r.steamId ?? steamOf.get(String(r.userId));
		return steamId ? [{ decidedAt: r.decidedAt ?? r.openedAt, steamId }] : [];
	});
}

async function loadReach(
	rows: readonly PlanRow[],
	userOf: ReadonlyMap<string, UserRow>
): Promise<Reach> {
	const players = new Set(rows.flatMap((r) => r.copy.steamId ?? []));
	const ids = [...players].flatMap((s) => userOf.get(s)?._id ?? []);
	const mine = { userId: { $in: ids } };
	const since = { $gte: LIFT_FROM };
	const [linked, sessions, devices] = await Promise.all([
		AccountModel.find({ ...mine, providerId: "discord" }, { userId: 1 }).lean(),
		SessionModel.find(
			{ ...mine, $or: [{ createdAt: since }, { updatedAt: since }] },
			{ userId: 1 }
		).lean(),
		DeviceSessionModel.find(
			{ ...mine, createdAt: since },
			{ userId: 1 }
		).lean(),
	]);
	const distinct = (list: { userId?: unknown }[]) =>
		new Set(list.map((r) => String(r.userId))).size;
	return {
		discord: distinct(linked),
		players: players.size,
		signedIn: distinct([...sessions, ...devices]),
	};
}

async function loadPlan(now: Date) {
	const { bans: archive, unreadable } = await loadArchive();
	const steamIds = [...new Set(archive.flatMap((b) => b.steamId ?? []))];
	const moderators = archive.flatMap((b) => b.adminSteamId ?? []);
	const [banRows, laterBans, saved, users] = await Promise.all([
		BanModel.find({ sbppId: { $in: archive.map((b) => b.sbppId) } }).lean(),
		BanModel.find(
			{
				$and: [allServersFilter()],
				createdAt: { $gte: LIFT_FROM },
				steamId: { $in: steamIds },
			},
			{ createdAt: 1, steamId: 1 }
		).lean(),
		backups()
			.find({ coll: "ban", migration: RESTORE_ID })
			.project<{ docId: ObjectId }>({ docId: 1 })
			.toArray(),
		UserModel.find(
			{ steamId: { $in: [...new Set([...steamIds, ...moderators])] } },
			{ banExpires: 1, banned: 1, banReason: 1, role: 1, steamId: 1 }
		).lean<UserRow[]>(),
	]);
	const userOf = new Map(
		users.flatMap((u) => (u.steamId ? [[u.steamId, u] as const] : []))
	);
	const players = steamIds.flatMap((s) => userOf.get(s) ?? []);
	const [grantedAppeals, staff] = await Promise.all([
		loadGrantedAppeals(steamIds, players),
		loadStaff(steamIds, users, now),
	]);
	const rows = planRestore({
		archive,
		bans: banRows.map(
			(b): CurrentBan => ({
				id: String(b._id),
				revokedAt: b.revokedAt ?? null,
				revokedById: b.revokedById ? String(b.revokedById) : null,
				sbppId: Number(b.sbppId),
				steamId: b.steamId,
			})
		),
		grantedAppeals,
		laterBans,
		now,
		savedBanIds: new Set(saved.map((b) => String(b.docId))),
		staff,
	});
	const banOf = new Map(banRows.map((b) => [String(b._id), b]));
	return { banOf, players, rows, unreadable, userOf };
}

type Loaded = Awaited<ReturnType<typeof loadPlan>>;

const toRestore = (loaded: Loaded) =>
	loaded.rows.flatMap(({ ban, copy, result }) => {
		const row = ban ? loaded.banOf.get(ban.id) : undefined;
		if (!(row && result === "restore")) {
			return [];
		}
		return [
			{
				copy,
				moderatorId: copy.adminSteamId
					? (loaded.userOf.get(copy.adminSteamId)?._id ?? null)
					: null,
				row,
				user: loaded.userOf.get(row.steamId) ?? null,
			},
		];
	});

type Restore = ReturnType<typeof toRestore>[number];

function differences(restores: readonly Restore[]): RestoreSummary["differs"] {
	const count = (differs: (r: Restore) => boolean) =>
		restores.filter(differs).length;
	return {
		expiry: count(
			({ copy, row }) =>
				copy.permanent !== row.permanent ||
				copy.expiresAt?.getTime() !== row.expiresAt?.getTime()
		),
		moderator: count(
			({ moderatorId, row }) =>
				moderatorId !== null && String(moderatorId) !== String(row.bannedById)
		),
		reason: count(({ copy, row }) => copy.reason !== row.reason),
		start: count(
			({ copy, row }) => copy.createdAt.getTime() !== row.createdAt.getTime()
		),
	};
}

/** Save every row the restore touches. The first copy stays the original. */
async function saveBackups(restores: readonly Restore[]): Promise<void> {
	const docs = new Map<string, Backup>();
	const add = (
		coll: Backup["coll"],
		docId: ObjectId,
		before: Record<string, unknown>
	) => {
		const _id = `${RESTORE_ID}:${coll}:${String(docId)}`;
		docs.set(_id, { _id, before, coll, docId, migration: RESTORE_ID });
	};
	for (const { row, user } of restores) {
		add("ban", row._id, { ...row });
		if (user) {
			const { banExpires, banned, banReason } = user;
			add("user", user._id, {
				banExpires: banExpires ?? null,
				banned: banned ?? false,
				banReason: banReason ?? null,
			});
		}
	}
	await backups()
		.insertMany([...docs.values()], { ordered: false })
		.catch((error: unknown) => {
			// Saved by an earlier, interrupted run.
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		});
	const saved = await backups().countDocuments({
		_id: { $in: [...docs.keys()] },
	});
	if (saved !== docs.size) {
		throw new Error(`only ${saved} of ${docs.size} backups were saved`);
	}
}

/** Put one ban back; false when it changed since the plan. */
function restoreOne(
	{ copy, moderatorId, row, user }: Restore,
	now: Date
): Promise<boolean> {
	return withTransaction(async (session) => {
		const res = await BanModel.updateOne(
			{ _id: row._id, revokedAt: row.revokedAt },
			{
				$set: {
					createdAt: copy.createdAt,
					lengthSeconds: copy.lengthSeconds,
					permanent: copy.permanent,
					reason: copy.reason,
					...(copy.expiresAt ? { expiresAt: copy.expiresAt } : {}),
					...(moderatorId ? { bannedById: moderatorId } : {}),
				},
				$unset: {
					revokedAt: 1,
					revokedById: 1,
					...(copy.expiresAt ? {} : { expiresAt: 1 }),
				},
			},
			{ session }
		);
		if (res.modifiedCount === 0) {
			return false;
		}
		if (user) {
			await mirrorActiveBan(user._id, row.steamId, now, session);
		}
		await ServerLogModel.create(
			[
				{
					hostname: "Website",
					message: `"${ACTOR} <><>" restored SourceBans ban ${copy.sbppId} (${String(row._id)}) of ${row.steamId}: ${WHY}`,
					name: ACTOR,
					status: "optional",
				},
			],
			{ session }
		);
		return true;
	});
}

/** Plan the restore and, with `write`, do it unless the plan is refused. */
export async function restoreSourceBans({
	expected = EXPECTED,
	now = new Date(),
	write,
}: {
	expected?: { permanent: number; timed: number };
	now?: Date;
	write: boolean;
}): Promise<RestoreSummary> {
	const loaded = await loadPlan(now);
	const { players, rows, unreadable, userOf } = loaded;
	const restores = toRestore(loaded);
	const [plan, restore, tickets, liftedInWindow] = await Promise.all([
		loadReach(rows, userOf),
		loadReach(
			rows.filter((r) => r.result === "restore"),
			userOf
		),
		SupportTicketModel.find(
			{
				category: BAN_APPEAL_CATEGORY,
				createdAt: { $gte: LIFT_FROM },
				userId: { $in: players.map((u) => u._id) },
			},
			{ number: 1 }
		).lean(),
		BanModel.countDocuments({ revokedAt: { $gte: LIFT_FROM, $lt: LIFT_TO } }),
	]);
	const summary: RestoreSummary = {
		appealTickets: tickets.map((t) => t.number),
		changedMeanwhile: 0,
		differs: differences(restores),
		liftedInWindow,
		reach: { plan, restore },
		refused: refusals(rows, unreadable, expected),
		restored: 0,
		rows,
	};
	if (!write || summary.refused.length > 0 || restores.length === 0) {
		return summary;
	}
	await saveBackups(restores);
	try {
		for (const item of restores) {
			// biome-ignore lint/performance/noAwaitInLoops: one small transaction per ban, at most 94
			if (await restoreOne(item, now)) {
				summary.restored += 1;
				await bumpRevs(item.row.steamId, ["bans"], revFromDate(now)).catch(
					(error: unknown) => {
						logEvent("warn", { action: "sourcebans.rev_bump_failed" }, error);
					}
				);
			} else {
				summary.changedMeanwhile += 1;
			}
		}
	} finally {
		if (summary.restored > 0) {
			// Online game servers check their connected players again.
			await queueStaffRefresh([null]);
		}
	}
	return summary;
}
