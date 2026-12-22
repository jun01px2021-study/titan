// The titan.tf <-> community Discord ban sync (#1361): read both sides, work
// out what to do (./plan.ts) and do it. The API runs it every two minutes
// (jobs/pkg-admin.ts) with a cap on Discord writes per run; the backfill
// script runs it once with no cap, as a dry run unless told to write. Off
// while the bot token or the community server id is missing (./rest.ts).
import { AccountModel, BanModel, type mongoose, UserModel } from "@hype/db";
import { activeBanFilter } from "@hype/db/lib/bans";
import { allServersFilter } from "@hype/db/lib/server-scope";

import { logEvent } from "../../lib/request-log";
import {
	type DiscordOriginBan,
	type LinkedAccount,
	planSync,
	type SiteBan,
	type SyncAction,
	type SyncState,
	siteReason,
} from "./plan";
import {
	type BanAudit,
	type BanSyncConfig,
	banOnDiscord,
	banSyncConfig,
	listBans,
	recentBanAudit,
	unbanOnDiscord,
} from "./rest";
import {
	banOnSite,
	liftOnSite,
	markLifted,
	markSent,
	moderatorOf,
} from "./site";

type Oid = mongoose.Types.ObjectId;

interface BanRow {
	_id: Oid;
	createdAt: Date;
	discordBannedAt?: Date | null;
	discordLiftedAt?: Date | null;
	discordUserId?: string | null;
	expiresAt?: Date | null;
	permanent?: boolean;
	reason?: string;
	revokedAt?: Date | null;
	steamId: string;
	userId?: Oid | null;
}

const BAN_FIELDS = {
	createdAt: 1,
	discordBannedAt: 1,
	discordLiftedAt: 1,
	discordUserId: 1,
	expiresAt: 1,
	permanent: 1,
	reason: 1,
	revokedAt: 1,
	steamId: 1,
	userId: 1,
} as const;

/** Every titan account with Discord linked (one SteamID each). */
async function loadLinks(): Promise<LinkedAccount[]> {
	const accounts = await AccountModel.find(
		{ providerId: "discord" },
		{ accountId: 1, userId: 1 }
	).lean<{ accountId: string; userId: Oid }[]>();
	const users = await UserModel.find(
		{ _id: { $in: accounts.map((a) => a.userId) } },
		{ steamId: 1 }
	).lean<{ _id: Oid; steamId?: string | null }[]>();
	const steamOf = new Map(users.map((u) => [String(u._id), u.steamId]));
	return accounts.flatMap((a) => {
		const steamId = steamOf.get(String(a.userId));
		return steamId
			? [{ discordId: a.accountId, steamId, userId: String(a.userId) }]
			: [];
	});
}

const isActive = (row: BanRow, now: Date) =>
	!row.revokedAt &&
	(row.permanent === true || (row.expiresAt?.getTime() ?? 0) > now.getTime());

/** Active site bans for every server of linked accounts, or sent to Discord. */
async function loadSiteBans(
	links: LinkedAccount[],
	now: Date
): Promise<SiteBan[]> {
	// "discord" as const: the find() filter types reject a widened string for the enum.
	const notFromDiscord = { origin: { $ne: "discord" as const } };
	const [linked, sent] = await Promise.all([
		BanModel.find(
			{
				...activeBanFilter({ $in: links.map((l) => l.steamId) }, now),
				...notFromDiscord,
			},
			BAN_FIELDS
		).lean<BanRow[]>(),
		BanModel.find(
			{
				$and: [
					{ $or: [{ permanent: true }, { expiresAt: { $gt: now } }] },
					allServersFilter(),
				],
				discordUserId: { $exists: true },
				revokedAt: { $exists: false },
				...notFromDiscord,
			},
			BAN_FIELDS
		).lean<BanRow[]>(),
	]);
	const userBySteam = new Map(links.map((l) => [l.steamId, l.userId]));
	const rows = new Map<string, BanRow>();
	for (const row of [...linked, ...sent]) {
		rows.set(String(row._id), row);
	}
	return [...rows.values()].map((row) => ({
		banId: String(row._id),
		discordBannedAt: row.discordBannedAt ?? null,
		discordUserId: row.discordUserId ?? null,
		expiresAt: row.permanent ? null : (row.expiresAt ?? null),
		reason: row.reason ?? "",
		userId:
			userBySteam.get(row.steamId) ?? (row.userId ? String(row.userId) : null),
	}));
}

async function loadDiscordOrigin(now: Date): Promise<DiscordOriginBan[]> {
	const rows = await BanModel.find(
		{ discordUserId: { $exists: true }, origin: "discord" },
		BAN_FIELDS
	).lean<BanRow[]>();
	return rows.flatMap((row) =>
		row.discordUserId
			? [
					{
						active: isActive(row, now),
						banId: String(row._id),
						createdAt: row.createdAt,
						discordLiftedAt: row.discordLiftedAt ?? null,
						discordUserId: row.discordUserId,
					},
				]
			: []
	);
}

/** Both sides' bans as the planner reads them. */
export async function loadSyncState(
	config: BanSyncConfig,
	now: Date
): Promise<SyncState> {
	const discordBans = await listBans(config);
	const links = await loadLinks();
	const [siteBans, discordOrigin] = await Promise.all([
		loadSiteBans(links, now),
		loadDiscordOrigin(now),
	]);
	return {
		discordBans,
		discordOrigin,
		linkByDiscord: new Map(links.map((l) => [l.discordId, l])),
		linkByUser: new Map(links.map((l) => [l.userId, l])),
		siteBans,
	};
}

export interface SyncSummary {
	/** Actions left for the next run (the per-run cap of Discord writes). */
	deferred: number;
	done: Record<SyncAction["kind"], number>;
	failed: number;
	planned: Record<SyncAction["kind"], number>;
	status: "off" | "ok";
	write: boolean;
}

const zero = (): Record<SyncAction["kind"], number> => ({
	"discord-ban": 0,
	"discord-unban": 0,
	"mark-sent": 0,
	"site-ban": 0,
	"site-lift": 0,
});

/** Discord accounts whose change failed lately: not retried for an hour. */
const failedUntil = new Map<string, number>();
const RETRY_AFTER_MS = 3_600_000;

const writesDiscord = (a: SyncAction) =>
	a.kind === "discord-ban" || a.kind === "discord-unban";

interface RunCtx {
	audit: Map<string, BanAudit> | null;
	config: BanSyncConfig;
	now: Date;
	state: SyncState;
}

async function act(action: SyncAction, ctx: RunCtx): Promise<void> {
	const { config, now } = ctx;
	switch (action.kind) {
		case "discord-ban":
			await banOnDiscord(config, action.discordId, action.reason);
			await markSent(action.banIds, action.discordId, now);
			return;
		case "mark-sent":
			await markSent(action.banIds, action.discordId, now);
			return;
		case "discord-unban":
			await unbanOnDiscord(
				config,
				action.discordId,
				action.why === "site-lifted"
					? "[titan.tf] the site ban made from this ban was lifted"
					: "[titan.tf] the titan.tf ban ended"
			);
			await markLifted(action.banIds, now);
			return;
		case "site-ban": {
			ctx.audit ??= await recentBanAudit(config);
			const audit = ctx.audit.get(action.discordId);
			const moderator = await moderatorOf(
				audit?.moderatorId
					? ctx.state.linkByDiscord.get(audit.moderatorId)
					: undefined
			);
			await banOnSite(
				{
					discordId: action.discordId,
					link: action.link,
					moderator,
					reason: siteReason(audit?.reason || action.reason),
				},
				now
			);
			return;
		}
		case "site-lift":
			await liftOnSite(action.banIds, now);
			return;
		default:
			return;
	}
}

export interface SyncOptions {
	config?: BanSyncConfig | null;
	/** Discord writes (bans and unbans) per run at most; unset: no cap. */
	maxDiscordWrites?: number;
	now?: Date;
	write: boolean;
}

/** One sync pass. A dry run only counts what it would do. */
export async function syncDiscordBans(
	options: SyncOptions
): Promise<SyncSummary> {
	const config =
		options.config === undefined ? banSyncConfig() : options.config;
	const summary: SyncSummary = {
		deferred: 0,
		done: zero(),
		failed: 0,
		planned: zero(),
		status: config ? "ok" : "off",
		write: options.write,
	};
	if (!config) {
		return summary;
	}
	const now = options.now ?? new Date();
	const state = await loadSyncState(config, now);
	const actions = planSync(state);
	for (const action of actions) {
		summary.planned[action.kind] += 1;
	}
	if (!options.write) {
		return summary;
	}
	const ctx: RunCtx = { audit: null, config, now, state };
	let discordWrites = 0;
	for (const action of actions) {
		const discord = writesDiscord(action);
		if ((failedUntil.get(action.discordId) ?? 0) > now.getTime()) {
			continue;
		}
		if (
			discord &&
			discordWrites >= (options.maxDiscordWrites ?? Number.POSITIVE_INFINITY)
		) {
			summary.deferred += 1;
			continue;
		}
		discordWrites += discord ? 1 : 0;
		try {
			// biome-ignore lint/performance/noAwaitInLoops: Discord rate limits; one change at a time
			await act(action, ctx);
			summary.done[action.kind] += 1;
			logEvent("info", {
				action: `discord-bans.${action.kind}`,
				discordBans: { bans: action.banIds.length },
			});
		} catch (error) {
			summary.failed += 1;
			failedUntil.set(action.discordId, now.getTime() + RETRY_AFTER_MS);
			logEvent("warn", { action: `discord-bans.${action.kind}-failed` }, error);
		}
	}
	return summary;
}
