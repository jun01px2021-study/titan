// Admin XP backfill sources for the community Discord server (#1202,
// ./backfill.ts). Neither has a live hook: moderation is also collected every
// few hours (./sweep-discord-mod.ts), activity only by the backfill.
//
// - Moderation (`discord_mod`): the server's audit log, read with the bot's
//   token: bans, kicks, timeouts and deleted messages (one entry each, however
//   many messages it covers). Discord keeps the audit log 45 days. The staff
//   member is the entry's actor through their linked Discord account. Tickets
//   opened in Discord are website tickets, so they pay as reports already.
// - Activity (`discord_activity`): a day on which a staff member was active in
//   the server, from the activity books the bot fills (`DiscordActivityDay`,
//   kept 3 days, filled while DISCORD_ACTIVITY_CREDITS is set).
import { DiscordActivityDayModel, mongoose } from "@hype/db";

import {
	type BackfillCollector,
	type BackfillCtx,
	type BackfillStep,
	type DiscordAuditDeps,
	grantStep,
} from "./backfill";

const API = "https://discord.com/api/v10";
const DISCORD_EPOCH_MS = 1_420_070_400_000;
const SNOWFLAKE_TIME_SHIFT = BigInt(22);
/** Audit log pages read per action type at most (100 entries each). */
const MAX_PAGES = 50;
const TIMEOUT_MS = 10_000;
/** Five minute slots that make a day on Discord count (15 minutes). */
export const DISCORD_ACTIVE_DAY_SLOTS = 3;
const DAY_MS = 86_400_000;

/** Audit log action types counted, with what the ledger line says. */
export const DISCORD_MOD_ACTIONS = {
	20: "kicked",
	22: "banned",
	24: "timed out",
	72: "deleted messages of",
	73: "bulk deleted messages",
} as const;
type ModAction = keyof typeof DISCORD_MOD_ACTIONS;
const MOD_ACTION_TYPES = Object.keys(DISCORD_MOD_ACTIONS).map(
	Number
) as ModAction[];

/** Discord refused an audit log read (403: no View Audit Log right). */
export class DiscordAuditError extends Error {
	readonly status: number;
	constructor(status: number) {
		super(`Discord audit log: HTTP ${status}`);
		this.status = status;
	}
}

export interface AuditEntry {
	action_type: number;
	changes?: { key: string; new_value?: unknown }[];
	id: string;
	options?: { count?: string };
	target_id?: string | null;
	user_id?: string | null;
}

/** When a Discord id (snowflake) was made. */
export const snowflakeTime = (id: string): Date =>
	// biome-ignore lint/suspicious/noBitwiseOperators: the id's documented layout
	new Date(Number(BigInt(id) >> SNOWFLAKE_TIME_SHIFT) + DISCORD_EPOCH_MS);

/** A member update counts only when it put the member in a timeout. */
export const isTimeout = (e: AuditEntry): boolean =>
	(e.changes ?? []).some(
		(c) => c.key === "communication_disabled_until" && !!c.new_value
	);

async function auditPage(
	deps: DiscordAuditDeps,
	type: ModAction,
	before: string | null
): Promise<AuditEntry[]> {
	const query = new URLSearchParams({
		action_type: String(type),
		limit: "100",
	});
	if (before) {
		query.set("before", before);
	}
	const url = `${API}/guilds/${deps.guildId}/audit-logs?${query}`;
	const get = deps.fetch ?? fetch;
	const init = (): RequestInit => ({
		headers: { Authorization: `Bot ${deps.token}` },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	let res = await get(url, init());
	if (res.status === 429) {
		// One wait as long as Discord asks (capped), then one retry.
		const body = (await res.json().catch(() => ({}))) as {
			retry_after?: number;
		};
		const wait = Math.min(10, Math.max(0.5, body.retry_after ?? 1));
		await new Promise((resolve) => setTimeout(resolve, wait * 1000));
		res = await get(url, init());
	}
	if (!res.ok) {
		throw new DiscordAuditError(res.status);
	}
	const data = (await res.json()) as { audit_log_entries?: AuditEntry[] };
	return data.audit_log_entries ?? [];
}

/** Every entry of one action type, newest first, back to `since`. */
async function auditEntries(
	deps: DiscordAuditDeps,
	type: ModAction,
	since: Date | null
): Promise<AuditEntry[]> {
	const out: AuditEntry[] = [];
	let before: string | null = null;
	for (let page = 0; page < MAX_PAGES; page += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each page starts where the last ended
		const entries = await auditPage(deps, type, before);
		const kept = since
			? entries.filter((e) => snowflakeTime(e.id) >= since)
			: entries;
		out.push(...kept);
		const last = entries.at(-1);
		if (entries.length < 100 || kept.length < entries.length || !last) {
			break;
		}
		before = last.id;
	}
	return out;
}

/** The ledger step of one audit log entry, or null when it does not count. */
export function discordModStep(
	ctx: BackfillCtx,
	e: AuditEntry
): BackfillStep | null {
	const verb = DISCORD_MOD_ACTIONS[e.action_type as ModAction];
	const userId = e.user_id ? ctx.staffByDiscordId.get(e.user_id) : undefined;
	if (!(verb && userId) || (e.action_type === 24 && !isTimeout(e))) {
		return null;
	}
	// Staff acting on each other (or themselves) is not moderation work.
	if (e.target_id && ctx.staffByDiscordId.has(e.target_id)) {
		return null;
	}
	const count = e.options?.count ? ` (${e.options.count})` : "";
	const target = e.action_type === 73 ? "" : ` Discord user ${e.target_id}`;
	return grantStep({
		at: snowflakeTime(e.id),
		reason: `${verb}${target}${count} on Discord`,
		source: "discord_mod",
		sourceId: `audit:${e.id}`,
		userId,
		where: "Discord",
	});
}

/** The ledger steps of one action type's audit log entries. */
async function moderationSteps(
	ctx: BackfillCtx,
	deps: DiscordAuditDeps,
	type: ModAction
): Promise<BackfillStep[]> {
	const entries = await auditEntries(deps, type, ctx.since);
	return entries.flatMap((e) => discordModStep(ctx, e) ?? []);
}

/**
 * Discord moderation for the scheduled job: a failed read throws before
 * anything is written, so the job reads the same entries again next time.
 */
export const collectDiscordModerationOrThrow: BackfillCollector = async (
	ctx
) => {
	const steps: BackfillStep[] = [];
	if (!ctx.discord) {
		return steps;
	}
	for (const type of MOD_ACTION_TYPES) {
		// biome-ignore lint/performance/noAwaitInLoops: one action type at a time (rate limits)
		steps.push(...(await moderationSteps(ctx, ctx.discord, type)));
	}
	return steps;
};

/** Bans, kicks, timeouts and deleted messages from the Discord audit log. */
export const collectDiscordModeration: BackfillCollector = async (ctx) => {
	const deps = ctx.discord;
	if (!deps) {
		ctx.notes.push(
			"Discord moderation skipped: no DISCORD_BOT_TOKEN and DISCORD_COMMUNITY_GUILD_ID"
		);
		return [];
	}
	if (ctx.staffByDiscordId.size === 0) {
		ctx.notes.push("Discord moderation skipped: no staff with Discord linked");
		return [];
	}
	const steps: BackfillStep[] = [];
	for (const type of MOD_ACTION_TYPES) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one action type at a time (rate limits)
			steps.push(...(await moderationSteps(ctx, deps, type)));
		} catch (error) {
			ctx.notes.push(
				`Discord audit log (${DISCORD_MOD_ACTIONS[type]}) not read: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
	return steps;
};

/** Days a staff member was active on the community Discord server. */
export const collectDiscordActivity: BackfillCollector = async (ctx) => {
	const rows = await DiscordActivityDayModel.find(
		{
			userId: {
				$in: [...ctx.staff.keys()].map((id) => new mongoose.Types.ObjectId(id)),
			},
			...(ctx.since
				? { day: { $gte: ctx.since.toISOString().slice(0, 10) } }
				: {}),
		},
		{ day: 1, slots: 1, userId: 1 }
	).lean<
		{ day: string; slots?: number[]; userId: mongoose.Types.ObjectId }[]
	>();
	return rows.flatMap((row) => {
		const slots = row.slots?.length ?? 0;
		const start = new Date(`${row.day}T00:00:00Z`);
		if (slots < DISCORD_ACTIVE_DAY_SLOTS || Number.isNaN(start.getTime())) {
			return [];
		}
		const userId = String(row.userId);
		return [
			grantStep({
				at: new Date(Math.min(start.getTime() + DAY_MS - 1, ctx.now.getTime())),
				reason: `active on Discord (${row.day}, ${slots * 5} minutes)`,
				source: "discord_activity",
				sourceId: `${userId}:${row.day}`,
				userId,
				where: "Discord",
			}),
		];
	});
};

export const DISCORD_COLLECTORS: readonly BackfillCollector[] = [
	collectDiscordModeration,
	collectDiscordActivity,
];
