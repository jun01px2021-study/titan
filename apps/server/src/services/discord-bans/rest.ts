// The community Discord server's bans through the titan.tf bot (#1361): read
// the ban list, ban, unban, and the audit log of recent bans (who banned).
// The bot is the one of #1339 (DISCORD_BOT_TOKEN, ../discord-feeds/bot.ts);
// the server is DISCORD_COMMUNITY_GUILD_ID (or DISCORD_GUILD_ID), as for the
// admin XP backfill. Without both, the sync is off.
import { botToken, DISCORD_API, type FetchLike } from "../discord-feeds/bot";

const TIMEOUT_MS = 10_000;
const PAGE = 1000;
/** Ban list pages read at most (1000 bans each); a longer list is refused. */
const MAX_PAGES = 20;
/** Discord keeps at most 512 characters of an audit log reason. */
const MAX_REASON = 512;
/** Audit log action types: a member banned, a member unbanned. */
export const MEMBER_BAN_ADD = 22;
/** Discord's error code for "this user is not banned". */
const UNKNOWN_BAN = 10_026;
const SNOWFLAKE_RE = /^\d{17,20}$/;
/** Half an emoji, left where a reason was cut: it can't be URL-encoded. */
const LONE_SURROGATE_RE = /\p{Surrogate}/gu;

export interface BanSyncConfig {
	fetch?: FetchLike;
	guildId: string;
	token: string;
}

type EnvLike = Record<string, string | undefined>;

/** The bot's token and community server, or null when either is missing. */
export function banSyncConfig(
	env: EnvLike = process.env,
	token: string | null = botToken()
): BanSyncConfig | null {
	const bot = token ?? botToken({ DISCORD_BOT_TOKEN: env.DISCORD_BOT_TOKEN });
	const guildId =
		env.DISCORD_COMMUNITY_GUILD_ID?.trim() || env.DISCORD_GUILD_ID?.trim();
	return bot && guildId && SNOWFLAKE_RE.test(guildId)
		? { guildId, token: bot }
		: null;
}

export class DiscordBanError extends Error {
	readonly status: number;
	constructor(what: string, status: number) {
		super(`Discord ${what}: HTTP ${status}`);
		this.status = status;
	}
}

/** The audit log reason header: URL-encoded, cut to Discord's limit. */
export function auditReason(reason: string): string {
	return encodeURIComponent(
		reason.slice(0, MAX_REASON).replace(LONE_SURROGATE_RE, "")
	);
}

async function call(
	config: BanSyncConfig,
	method: "DELETE" | "GET" | "PUT",
	path: string,
	reason?: string
): Promise<Response> {
	const headers: Record<string, string> = {
		authorization: `Bot ${config.token}`,
		"user-agent": "DiscordBot (https://titan.tf, 1.0)",
	};
	if (reason) {
		headers["x-audit-log-reason"] = auditReason(reason);
	}
	if (method === "PUT") {
		headers["content-type"] = "application/json";
	}
	const init = (): RequestInit => ({
		body:
			method === "PUT"
				? JSON.stringify({ delete_message_seconds: 0 })
				: undefined,
		headers,
		method,
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	const get = config.fetch ?? fetch;
	const url = `${DISCORD_API}${path}`;
	const res = await get(url, init());
	if (res.status !== 429) {
		return res;
	}
	// One wait as long as Discord asks (capped), then one retry.
	const body = (await res.json().catch(() => ({}))) as {
		retry_after?: number;
	};
	const wait = Math.min(10, Math.max(0.5, body.retry_after ?? 1));
	await new Promise((resolve) => setTimeout(resolve, wait * 1000));
	return await get(url, init());
}

interface BanEntry {
	reason?: string | null;
	user?: { id?: string };
}

/**
 * Every ban of the server: Discord user id -> reason ("" when none). Throws
 * when any part of the list is missing: an account left out would count as
 * unbanned.
 */
export async function listBans(
	config: BanSyncConfig
): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	let after = "";
	for (let page = 0; page < MAX_PAGES; page += 1) {
		const query = new URLSearchParams({ limit: String(PAGE) });
		if (after) {
			query.set("after", after);
		}
		// biome-ignore lint/performance/noAwaitInLoops: each page starts where the last ended
		const res = await call(
			config,
			"GET",
			`/guilds/${config.guildId}/bans?${query}`
		);
		if (!res.ok) {
			throw new DiscordBanError("ban list", res.status);
		}
		const entries = (await res.json()) as BanEntry[] | null;
		if (!Array.isArray(entries)) {
			throw new Error("Discord ban list: not a list");
		}
		for (const entry of entries) {
			const id = entry.user?.id;
			if (!id) {
				throw new Error("Discord ban list: a ban without a user");
			}
			out.set(id, entry.reason ?? "");
			after = id;
		}
		if (entries.length < PAGE) {
			return out;
		}
	}
	throw new Error(`Discord ban list: more than ${MAX_PAGES * PAGE} bans`);
}

/**
 * The reason of one account's ban ("" when none), or null when Discord says
 * it is not banned. Any other answer throws, "unknown server" included.
 */
export async function readBan(
	config: BanSyncConfig,
	discordId: string
): Promise<string | null> {
	const res = await call(
		config,
		"GET",
		`/guilds/${config.guildId}/bans/${discordId}`
	);
	const body = (await res.json().catch(() => null)) as
		| (BanEntry & { code?: number })
		| null;
	if (res.status === 404 && body?.code === UNKNOWN_BAN) {
		return null;
	}
	if (!(res.ok && body?.user?.id === discordId)) {
		throw new DiscordBanError("ban read", res.status);
	}
	return body.reason ?? "";
}

/** Ban a Discord user (messages kept). Throws when Discord refuses. */
export async function banOnDiscord(
	config: BanSyncConfig,
	discordId: string,
	reason: string
): Promise<void> {
	const res = await call(
		config,
		"PUT",
		`/guilds/${config.guildId}/bans/${discordId}`,
		reason
	);
	if (!res.ok) {
		throw new DiscordBanError("ban", res.status);
	}
}

/** Lift a Discord ban; one that is already gone (404) counts as lifted. */
export async function unbanOnDiscord(
	config: BanSyncConfig,
	discordId: string,
	reason: string
): Promise<void> {
	const res = await call(
		config,
		"DELETE",
		`/guilds/${config.guildId}/bans/${discordId}`,
		reason
	);
	if (!(res.ok || res.status === 404)) {
		throw new DiscordBanError("unban", res.status);
	}
}

export interface BanAudit {
	moderatorId: string | null;
	reason: string;
}

interface AuditEntry {
	reason?: string | null;
	target_id?: string | null;
	user_id?: string | null;
}

interface AuditPage {
	audit_log_entries?: AuditEntry[];
}

/**
 * Who banned whom lately (the last 100 bans of the audit log, newest first
 * wins): banned Discord user id -> moderator and reason. Empty when the audit
 * log cannot be read; the ban list alone is enough to sync.
 */
export async function recentBanAudit(
	config: BanSyncConfig
): Promise<Map<string, BanAudit>> {
	const out = new Map<string, BanAudit>();
	const query = new URLSearchParams({
		action_type: String(MEMBER_BAN_ADD),
		limit: "100",
	});
	const res = await call(
		config,
		"GET",
		`/guilds/${config.guildId}/audit-logs?${query}`
	).catch(() => null);
	if (!res?.ok) {
		return out;
	}
	const data = (await res.json().catch(() => null)) as AuditPage | null;
	for (const entry of data?.audit_log_entries ?? []) {
		if (entry.target_id && !out.has(entry.target_id)) {
			out.set(entry.target_id, {
				moderatorId: entry.user_id ?? null,
				reason: entry.reason ?? "",
			});
		}
	}
	return out;
}
