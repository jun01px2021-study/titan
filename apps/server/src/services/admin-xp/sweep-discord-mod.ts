// Team level XP for Discord moderation on a schedule (#1362). The job
// `admin-xp-discord-mod` (jobs/pkg-admin.ts) reads the community server's
// audit log from its saved position and pays new entries through the backfill
// (./backfill.ts, ./backfill-discord.ts), so both use the same ledger keys and
// an entry read twice pays once.
//
// - The position (JobRun `position`) is the start of the last good run. It
//   moves only once every entry is in the ledger; each run reads OVERLAP_MS
//   further back. The first run reads all Discord keeps (45 days).
// - Without the bot token or the server id, or when Discord answers 403 or
//   429, the run writes nothing, keeps its position and says why in its
//   result. Any other failure throws, so the runner reports it.
import { JobRunModel } from "@hype/db";

import { banSyncConfig } from "../discord-bans/rest";
import { type DiscordAuditDeps, runAdminXpBackfill } from "./backfill";
import {
	collectDiscordModerationOrThrow,
	DiscordAuditError,
} from "./backfill-discord";

/** How far before its position a run reads. */
export const OVERLAP_MS = 24 * 3_600_000;
/** No View Audit Log right, or still rate limited after one retry. */
const QUIET_STATUSES = new Set([403, 429]);

export interface DiscordModSweepOptions {
	/** Unset: from the environment, as the Discord ban sync reads it. */
	discord?: DiscordAuditDeps | null;
	/** The JobRun row that keeps the position. */
	jobName: string;
	now: Date;
}

export interface DiscordModSweepResult {
	/** Why nothing was read (status "off" or "unavailable"). */
	reason?: string;
	/** Entries whose row was there already. */
	skipped: number;
	status: "off" | "ok" | "unavailable";
	written: number;
}

function discordFromEnv(): DiscordAuditDeps | null {
	const config = banSyncConfig();
	return config ? { guildId: config.guildId, token: config.token } : null;
}

/** Pay the Discord moderation since the last good run. */
export async function sweepDiscordModXp(
	options: DiscordModSweepOptions
): Promise<DiscordModSweepResult> {
	const { jobName, now } = options;
	const discord =
		options.discord === undefined ? discordFromEnv() : options.discord;
	if (!discord) {
		return {
			reason: "no DISCORD_BOT_TOKEN and DISCORD_COMMUNITY_GUILD_ID",
			skipped: 0,
			status: "off",
			written: 0,
		};
	}
	const run = await JobRunModel.findOne(
		{ name: jobName },
		{ position: 1 }
	).lean<{ position?: Date | null }>();
	const since = run?.position
		? new Date(run.position.getTime() - OVERLAP_MS)
		: null;
	try {
		const summary = await runAdminXpBackfill({
			collectors: [collectDiscordModerationOrThrow],
			discord,
			now,
			quiet: true,
			since,
			write: true,
		});
		if (summary.failed > 0) {
			throw new Error(`${summary.failed} Discord moderation rows not written`);
		}
		await JobRunModel.updateOne({ name: jobName }, { $set: { position: now } });
		return {
			skipped: summary.skipped,
			status: "ok",
			written: summary.written,
		};
	} catch (error) {
		if (
			error instanceof DiscordAuditError &&
			QUIET_STATUSES.has(error.status)
		) {
			return {
				reason: error.message,
				skipped: 0,
				status: "unavailable",
				written: 0,
			};
		}
		throw error;
	}
}
