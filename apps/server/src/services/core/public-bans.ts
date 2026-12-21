// The public Ban Board (titantf/titan#433): every ban with only its public
// fields, for /bans and the "Ban history" card of a profile. Who issued or
// lifted a ban, staff notes and appeals stay in the admin tools; a ban row
// holds no address or email, and nothing here selects more than the fields
// the board shows.
import type {
	PlayerBanHistory,
	PublicBan,
	PublicBanFilter,
	PublicBanPage,
	PublicBanStatus,
} from "@hype/contracts/public-bans";
import { BanModel, GameServerModel, ProfileModel } from "@hype/db";
import { pageResult } from "@hype/db/lib/pagination";
import {
	isAllServers,
	normalizeServers,
	SCOPE_TAG_PREFIX,
} from "@hype/db/lib/server-scope";
import { isSteamId64 } from "@hype/db/lib/steamid";
import type { Types } from "mongoose";

import { serverLabel } from "../servers/live";
import {
	caseInsensitivePrefix,
	SEARCH_MAX_TIME_MS,
	withSearchSlot,
} from "./text-search";

/** Bans listed on a profile's "Ban history" card (the board has the rest). */
export const HISTORY_LIMIT = 10;

/** Players a name search can match (the board filters bans by their ids). */
const NAME_MATCH_LIMIT = 200;

/** The only ban fields read: the public ones. */
const PUBLIC_FIELDS = {
	createdAt: 1,
	expiresAt: 1,
	legacyId: 1,
	permanent: 1,
	reason: 1,
	revokedAt: 1,
	servers: 1,
	steamId: 1,
} as const;

interface BanRow {
	_id: Types.ObjectId;
	createdAt?: Date | null;
	expiresAt?: Date | null;
	legacyId?: number | string | null;
	permanent?: boolean | null;
	reason?: string | null;
	revokedAt?: Date | null;
	servers?: string[] | null;
	steamId: string;
}

type Filter = Record<string, unknown>;

/** Mongo filter of one status (every ban for "all"). */
function statusFilter(status: PublicBanFilter, now: Date): Filter {
	if (status === "lifted") {
		return { revokedAt: { $ne: null } };
	}
	if (status === "active") {
		return {
			$or: [{ permanent: true }, { expiresAt: { $gt: now } }],
			revokedAt: null,
		};
	}
	if (status === "expired") {
		return {
			$or: [{ expiresAt: { $lte: now } }, { expiresAt: null }],
			permanent: { $ne: true },
			revokedAt: null,
		};
	}
	return {};
}

function statusOf(ban: BanRow, now: Date): PublicBanStatus {
	if (ban.revokedAt) {
		return "lifted";
	}
	if (ban.permanent || (ban.expiresAt && ban.expiresAt > now)) {
		return "active";
	}
	return "expired";
}

/** "Server #12" for each server id of the page's limited bans (one read). */
async function serverLabels(rows: BanRow[]): Promise<Map<string, string>> {
	const ids = new Set<string>();
	for (const row of rows.filter((r) => !isAllServers(r.servers))) {
		for (const entry of normalizeServers(row.servers)) {
			if (!entry.startsWith(SCOPE_TAG_PREFIX)) {
				ids.add(entry);
			}
		}
	}
	if (ids.size === 0) {
		return new Map();
	}
	const nodes = await GameServerModel.find({ _id: { $in: [...ids] } })
		.select({ legacyId: 1 })
		.lean();
	return new Map(nodes.map((n) => [String(n._id), serverLabel(n)]));
}

function scopeOf(
	servers: BanRow["servers"],
	labels: Map<string, string>
): Pick<PublicBan, "allServers" | "servers"> {
	if (isAllServers(servers)) {
		return { allServers: true, servers: [] };
	}
	return {
		allServers: false,
		servers: normalizeServers(servers).map((entry) =>
			entry.startsWith(SCOPE_TAG_PREFIX)
				? `Mode ${entry.slice(SCOPE_TAG_PREFIX.length)}`
				: `Server #${labels.get(entry) ?? entry.slice(-4)}`
		),
	};
}

/** Public rows for a page of bans: names, avatars and server labels joined. */
async function toPublicBans(rows: BanRow[], now: Date): Promise<PublicBan[]> {
	if (rows.length === 0) {
		return [];
	}
	const steamIds = [...new Set(rows.map((r) => r.steamId))];
	const [profiles, labels] = await Promise.all([
		ProfileModel.find({ steamId: { $in: steamIds } })
			.select({ avatar: 1, name: 1, steamId: 1 })
			.lean(),
		serverLabels(rows),
	]);
	const players = new Map(profiles.map((p) => [p.steamId, p]));
	return rows.map((row) => {
		const profile = players.get(row.steamId);
		const legacy =
			row.legacyId === undefined || row.legacyId === null
				? null
				: String(row.legacyId);
		return {
			...scopeOf(row.servers, labels),
			createdAt: (row.createdAt ?? row._id.getTimestamp()).toISOString(),
			expiresAt:
				row.permanent || !row.expiresAt ? null : row.expiresAt.toISOString(),
			id: legacy ?? String(row._id),
			permanent: Boolean(row.permanent),
			player: {
				avatar: profile?.avatar ?? "",
				name: profile?.name || row.steamId,
				steamId: row.steamId,
			},
			reason: row.reason ?? "",
			status: statusOf(row, now),
		};
	});
}

/**
 * SteamIDs a board search matches: a SteamID64 is itself, anything else is
 * the start of a player name (null when the search is empty).
 */
async function searchedSteamIds(q: string): Promise<string[] | null> {
	const term = q.trim();
	if (!term) {
		return null;
	}
	if (isSteamId64(term)) {
		return [term];
	}
	const profiles = await withSearchSlot(() =>
		ProfileModel.find(caseInsensitivePrefix("name", term))
			.select({ steamId: 1 })
			.limit(NAME_MATCH_LIMIT)
			.maxTimeMS(SEARCH_MAX_TIME_MS)
			.lean()
			.exec()
	);
	return profiles.map((p) => p.steamId);
}

export interface BanBoardQuery {
	limit: number;
	page: number;
	q?: string;
	status: PublicBanFilter;
	steamId?: string;
}

/** One page of the Ban Board, newest first. */
export async function banBoard(query: BanBoardQuery): Promise<PublicBanPage> {
	const now = new Date();
	const { limit, page } = query;
	const matched = query.steamId
		? [query.steamId]
		: await searchedSteamIds(query.q ?? "");
	if (matched && matched.length === 0) {
		return pageResult([], 0, { limit, page });
	}
	const filter: Filter = {
		...statusFilter(query.status, now),
		...(matched ? { steamId: { $in: matched } } : {}),
	};
	const [rows, total] = await Promise.all([
		BanModel.find(filter)
			.select(PUBLIC_FIELDS)
			.sort("-createdAt -_id")
			.skip((page - 1) * limit)
			.limit(limit)
			.lean<BanRow[]>(),
		BanModel.countDocuments(filter),
	]);
	return pageResult(await toPublicBans(rows, now), total, { limit, page });
}

/** A player's latest bans, how many they have and whether one is in force. */
export async function playerBanHistory(
	steamId: string
): Promise<PlayerBanHistory> {
	const now = new Date();
	const [rows, total, active] = await Promise.all([
		BanModel.find({ steamId })
			.select(PUBLIC_FIELDS)
			.sort("-createdAt -_id")
			.limit(HISTORY_LIMIT)
			.lean<BanRow[]>(),
		BanModel.countDocuments({ steamId }),
		BanModel.exists({ ...statusFilter("active", now), steamId }),
	]);
	return {
		active: active !== null,
		items: await toPublicBans(rows, now),
		total,
	};
}
