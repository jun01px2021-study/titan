// Admin XP backfill sources for moderation (#1202, ./backfill.ts): bans
// (website, in game and imported, with the live take-back rules for lifted
// ones; imported bans get their issuer from the in-game ban line), decided
// ban appeals, and time on game servers (`admin.presence` since 21 Dec 2026,
// before that the daily playtime books). In-game kicks, mutes, gags and
// warnings are read from the staff log (./backfill-ingame.ts). Every step
// uses the live hook's ledger key (./hooks-bans.ts, ./hooks-presence.ts).
import { ADMIN_XP_SERVER_TIME_BLOCK_MIN } from "@hype/contracts/admin-xp";
import {
	BanModel,
	BanReviewModel,
	GameEventModel,
	GamePlaytimeDayModel,
	GameServerModel,
	mongoose,
} from "@hype/db";
import { ADMIN_PRESENCE_MIN_HUMANS } from "@hype/game-contract";

import {
	type BackfillCollector,
	type BackfillCtx,
	type BackfillStep,
	grantStep,
	isStaffId,
	sinceFilter,
	staffIdOf,
	takeBackStep,
} from "./backfill";
import { type StaffLine, staffLines } from "./backfill-ingame";
import { liftTakesBack } from "./hooks-bans";
import {
	blockId,
	dayKey,
	SERVER_TIME_MAX_BLOCKS,
	serverTimeBlocks,
} from "./hooks-presence";

type ObjectId = mongoose.Types.ObjectId;

const BLOCK_SECONDS = ADMIN_XP_SERVER_TIME_BLOCK_MIN * 60;
const DAY_MS = 86_400_000;

const staffOids = (ctx: BackfillCtx) =>
	[...ctx.staff.keys()].map((id) => new mongoose.Types.ObjectId(id));

/** Game server id -> its name in the ledger (alias, else address). */
async function serverNames(): Promise<Map<string, string>> {
	const rows = await GameServerModel.find({}, { address: 1, alias: 1 }).lean<
		{ _id: ObjectId; address: string; alias?: string | null }[]
	>();
	return new Map(rows.map((r) => [String(r._id), r.alias || r.address]));
}

interface BanOrigin {
	/** The staff member who issued it in game (the event's player). */
	staffId: string | null;
	where: string | undefined;
}

/** Ban id -> the game server and issuer of an in-game ban (`admin.ban`). */
async function banOrigins(
	ctx: BackfillCtx,
	names: Map<string, string>
): Promise<Map<string, BanOrigin>> {
	const rows = await GameEventModel.find(
		{
			class: "admin",
			"result.banId": { $type: "string" },
			status: "applied",
			type: "admin.ban",
		},
		{ "result.banId": 1, serverId: 1, steamId: 1, userId: 1 }
	).lean<
		{
			result?: { banId?: string };
			serverId: ObjectId;
			steamId?: string | null;
			userId?: ObjectId | null;
		}[]
	>();
	const out = new Map<string, BanOrigin>();
	for (const row of rows) {
		if (row.result?.banId) {
			out.set(row.result.banId, {
				staffId: staffIdOf(ctx, row.userId, row.steamId),
				where: names.get(String(row.serverId)),
			});
		}
	}
	return out;
}

/** Bans without a recorded issuer are matched to a ban line this close. */
const BAN_LINE_MS = 15 * 60_000;

/**
 * The staff member whose in-game ban line banned `steamId` closest to `at`
 * (within BAN_LINE_MS): the issuer of imported bans, which keep none.
 */
function banLineIssuer(lines: StaffLine[]) {
	const byTarget = new Map<string, StaffLine[]>();
	for (const line of lines) {
		if (line.action.kind === "ban" && line.staffId && line.targetSteamId) {
			const list = byTarget.get(line.targetSteamId) ?? [];
			list.push(line);
			byTarget.set(line.targetSteamId, list);
		}
	}
	return (steamId: string, at: Date): StaffLine | null => {
		let best: StaffLine | null = null;
		let gap = BAN_LINE_MS;
		for (const line of byTarget.get(steamId) ?? []) {
			const d = Math.abs(line.at.getTime() - at.getTime());
			if (d <= gap) {
				best = line;
				gap = d;
			}
		}
		return best;
	};
}

interface BanRow {
	_id: ObjectId;
	bannedById?: ObjectId | null;
	createdAt: Date;
	revokedAt?: Date | null;
	revokedById?: ObjectId | null;
	steamId: string;
	userId?: ObjectId | null;
}

/** "<SteamID64>|<ms>" of every case that lifted bans, at the lift time. */
async function reviewLifts(): Promise<Set<string>> {
	const rows = await BanReviewModel.find(
		{ decidedAt: { $ne: null }, outcome: "lifted" },
		{ decidedAt: 1, steamId: 1 }
	).lean<{ decidedAt: Date; steamId?: string | null }[]>();
	return new Set(
		rows.map((r) => `${r.steamId ?? ""}|${r.decidedAt.getTime()}`)
	);
}

/**
 * Bans: pay the issuer; take back the ones the live lift rules would. Bans
 * imported from the legacy site and SourceBans++ keep no issuer: theirs is
 * the staff member of the `admin.ban` event, else of the in-game ban line.
 */
export const collectBans: BackfillCollector = async (ctx) => {
	const [bans, lifts, names, lines] = await Promise.all([
		BanModel.find(
			{
				$or: [{ bannedById: { $in: staffOids(ctx) } }, { bannedById: null }],
				...sinceFilter(ctx, "createdAt"),
			},
			{
				bannedById: 1,
				createdAt: 1,
				revokedAt: 1,
				revokedById: 1,
				steamId: 1,
				userId: 1,
			}
		).lean<BanRow[]>(),
		reviewLifts(),
		serverNames(),
		staffLines(ctx),
	]);
	const origins = await banOrigins(ctx, names);
	const lineIssuer = banLineIssuer(lines);
	const steps: BackfillStep[] = [];
	for (const ban of bans) {
		const id = String(ban._id);
		const origin = origins.get(id);
		const line = ban.bannedById ? null : lineIssuer(ban.steamId, ban.createdAt);
		const issuer = ban.bannedById
			? String(ban.bannedById)
			: (origin?.staffId ?? line?.staffId ?? null);
		if (!issuer) {
			continue;
		}
		steps.push(
			grantStep({
				at: ban.createdAt,
				reason: `banned "${ban.steamId}"`,
				source: "ban",
				sourceId: id,
				target: { steamId: ban.steamId, userId: ban.userId ?? null },
				userId: issuer,
				where: origin?.where ?? line?.where,
			})
		);
		if (!ban.revokedAt) {
			continue;
		}
		// An in-game unban lifts the actor's own bans and leaves revokedById unset.
		const reason = liftTakesBack(
			{ bannedById: issuer, createdAt: ban.createdAt, id },
			{
				byId: ban.revokedById ?? issuer,
				review: lifts.has(`${ban.steamId}|${ban.revokedAt.getTime()}`),
			},
			ban.revokedAt
		);
		if (reason) {
			steps.push(
				takeBackStep({ at: ban.revokedAt, reason, source: "ban", sourceId: id })
			);
		}
	}
	return steps;
};

interface CaseRow {
	_id: ObjectId;
	decidedAt: Date;
	decidedById?: ObjectId | null;
	outcome: "lifted" | "upheld";
	override?: boolean;
	playerName?: string;
	steamId?: string | null;
	userId: ObjectId;
	votes?: { voterId: ObjectId }[];
}

/** Decided appeals: each voter, and root when root decided it. */
export const collectAppeals: BackfillCollector = async (ctx) => {
	const cases = await BanReviewModel.find(
		{
			decidedAt: { $ne: null },
			outcome: { $in: ["lifted", "upheld"] },
			ticketNumber: { $ne: null },
			...sinceFilter(ctx, "decidedAt"),
		},
		{
			decidedAt: 1,
			decidedById: 1,
			outcome: 1,
			override: 1,
			playerName: 1,
			steamId: 1,
			userId: 1,
			"votes.voterId": 1,
		}
	).lean<CaseRow[]>();
	return cases.flatMap((c) => {
		const ids = new Set(
			[
				...(c.votes ?? []).map((v) => v.voterId),
				c.override ? c.decidedById : null,
			].flatMap((id) => (id ? [String(id)] : []))
		);
		return [...ids]
			.filter((id) => isStaffId(ctx, id))
			.map((id) =>
				grantStep({
					at: c.decidedAt,
					reason: `decided the ban appeal of ${c.playerName || "a player"} (${c.outcome})`,
					source: "appeal",
					sourceId: `${String(c._id)}:${id}`,
					target: { steamId: c.steamId ?? null, userId: c.userId },
					userId: id,
				})
			);
	});
};

interface PresenceRow {
	active?: { seconds?: number; steamId?: string }[];
	occurredAt: Date;
	serverId: ObjectId;
}

/**
 * Time on game servers (`admin.presence`): per staff member and UTC day, a
 * `server_time` block each time their counted seconds pass another 30
 * minutes, at the report that completed it, up to the daily cap.
 */
export const collectServerTime: BackfillCollector = async (ctx) => {
	const names = await serverNames();
	const cursor = GameEventModel.aggregate<PresenceRow>([
		{
			$match: {
				class: "admin",
				"extra.active.0": { $exists: true },
				"extra.humans": { $gte: ADMIN_PRESENCE_MIN_HUMANS },
				status: "applied",
				type: "admin.presence",
				...sinceFilter(ctx, "occurredAt"),
			},
		},
		{ $project: { active: "$extra.active", occurredAt: 1, serverId: 1 } },
		{ $sort: { occurredAt: 1 } },
	])
		.allowDiskUse(true)
		.cursor();
	const days = new Map<string, { blocks: number; seconds: number }>();
	const steps: BackfillStep[] = [];
	for await (const row of cursor) {
		for (const entry of row.active ?? []) {
			const userId = entry.steamId && ctx.staffBySteamId.get(entry.steamId);
			if (!userId) {
				continue;
			}
			const key = `${userId}|${dayKey(row.occurredAt)}`;
			const day = days.get(key) ?? { blocks: 0, seconds: 0 };
			days.set(key, day);
			day.seconds += entry.seconds ?? 0;
			while (
				day.blocks < SERVER_TIME_MAX_BLOCKS &&
				day.seconds >= (day.blocks + 1) * BLOCK_SECONDS
			) {
				day.blocks += 1;
				steps.push(
					grantStep({
						at: row.occurredAt,
						reason: `${ADMIN_XP_SERVER_TIME_BLOCK_MIN} minutes active on game servers (${dayKey(row.occurredAt)}, block ${day.blocks})`,
						source: "server_time",
						sourceId: blockId(userId, row.occurredAt, day.blocks),
						userId,
						where: names.get(String(row.serverId)) ?? "a game server",
					})
				);
			}
		}
	}
	steps.push(...(await playtimeDaySteps(ctx, days)));
	return steps;
};

/**
 * Days before `admin.presence` (or with less of it): the daily playtime
 * books (`GamePlaytimeDay`, kept 40 days) of staff, time in game minus the
 * time flagged AFK, pay the blocks presence did not, at the end of the day.
 * Same block keys as the live hook, so a block is never paid twice.
 */
async function playtimeDaySteps(
	ctx: BackfillCtx,
	paid: Map<string, { blocks: number }>
): Promise<BackfillStep[]> {
	const rows = await GamePlaytimeDayModel.find(
		{
			steamId: { $in: [...ctx.staffBySteamId.keys()] },
			...(ctx.since ? { day: { $gte: dayKey(ctx.since) } } : {}),
		},
		{ afk: 1, day: 1, steamId: 1, total: 1 }
	).lean<{ afk?: number; day: string; steamId: string; total?: number }[]>();
	const steps: BackfillStep[] = [];
	for (const row of rows) {
		const userId = ctx.staffBySteamId.get(row.steamId);
		const start = new Date(`${row.day}T00:00:00Z`);
		if (!userId || Number.isNaN(start.getTime())) {
			continue;
		}
		const at = new Date(
			Math.min(start.getTime() + DAY_MS - 1, ctx.now.getTime())
		);
		const active = Math.max(0, (row.total ?? 0) - (row.afk ?? 0));
		const blocks = serverTimeBlocks(active);
		const from = (paid.get(`${userId}|${row.day}`)?.blocks ?? 0) + 1;
		for (let n = from; n <= blocks; n += 1) {
			steps.push(
				grantStep({
					at,
					reason: `${ADMIN_XP_SERVER_TIME_BLOCK_MIN} minutes in game (${row.day}, block ${n}, daily playtime)`,
					source: "server_time",
					sourceId: blockId(userId, start, n),
					userId,
					where: "game servers",
				})
			);
		}
	}
	return steps;
}

export const MODERATION_COLLECTORS: readonly BackfillCollector[] = [
	collectBans,
	collectAppeals,
	collectServerTime,
];
