/**
 * Pure part of the one-time weddings import (#764, import-weddings.ts): the
 * legacy SourceMod weddings plugin's `weddings_marriages` /
 * `weddings_proposals` rows → Mongo `Marriage` / `MarriageProposal` plans.
 * No database access here, so it is unit-tested on its own.
 */
import { STEAMID64_BASE, toSteam3, tryToSteamId64 } from "@hype/db/lib/steamid";

/* ----------------------------- columns ---------------------------------- */

/** Accepted column names per field, first match wins (case-insensitive). */
export const MARRIAGE_COLUMNS = {
	score: ["score", "points"],
	source: ["source_id", "source", "source_steamid", "source_auth"],
	target: ["target_id", "target", "target_steamid", "target_auth"],
	timestamp: ["timestamp", "time", "date", "since", "created"],
} as const;

export const PROPOSAL_COLUMNS = {
	source: MARRIAGE_COLUMNS.source,
	target: MARRIAGE_COLUMNS.target,
} as const;

/** Map each field to the actual column name, or list the missing fields. */
export function resolveColumns<K extends string>(
	available: readonly string[],
	spec: Record<K, readonly string[]>,
	required: readonly K[]
): { columns: Partial<Record<K, string>>; missing: K[] } {
	const byLower = new Map(available.map((name) => [name.toLowerCase(), name]));
	const columns: Partial<Record<K, string>> = {};
	for (const field of Object.keys(spec) as K[]) {
		const hit = spec[field].find((name) => byLower.has(name));
		if (hit) {
			columns[field] = byLower.get(hit);
		}
	}
	return { columns, missing: required.filter((field) => !columns[field]) };
}

/* ------------------------------ values ---------------------------------- */

const STEAMID64_ZERO = STEAMID64_BASE.toString();

/**
 * Any SteamID the plugin may have stored (Steam3 "[U:1:x]", SteamID2
 * "STEAM_0:y:z", SteamID64, bare account id) → SteamID64, or null for bots,
 * "STEAM_ID_PENDING", account id 0 and garbage.
 */
export function legacySteamId64(raw: unknown): string | null {
	if (
		typeof raw !== "string" &&
		typeof raw !== "number" &&
		typeof raw !== "bigint"
	) {
		return null;
	}
	const id = tryToSteamId64(typeof raw === "string" ? raw.trim() : raw);
	return id && id !== STEAMID64_ZERO ? id : null;
}

/** Unix seconds (or ms, or a DATETIME) → Date; null when missing or 0. */
export function legacyTime(raw: unknown): Date | null {
	if (raw instanceof Date) {
		return Number.isNaN(raw.getTime()) || raw.getTime() <= 0 ? null : raw;
	}
	const n = typeof raw === "bigint" ? Number(raw) : Number(raw);
	if (raw === null || raw === "" || !Number.isFinite(n) || n <= 0) {
		return null;
	}
	return new Date(n > 1e12 ? n : n * 1000);
}

export function legacyScore(raw: unknown): number {
	const n = typeof raw === "bigint" ? Number(raw) : Number(raw);
	return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}

/** legacyId of a couple / proposal: "<source Steam3>|<target Steam3>". */
export const legacyPairId = (source: string, target: string): string =>
	`${toSteam3(source)}|${toSteam3(target)}`;

const pairOf = (a: string, b: string): string => [a, b].sort().join(":");

/* ----------------------------- marriages -------------------------------- */

export interface LegacyMarriageRow {
	score?: unknown;
	source: unknown;
	target: unknown;
	timestamp?: unknown;
}

export interface LegacyCouple {
	legacyId: string;
	/** True when no legacy row of the pair had a timestamp (since = import time). */
	noTimestamp: boolean;
	score: number;
	since: Date;
	sourceSteamId: string;
	targetSteamId: string;
}

export interface MarriageDedupe {
	couples: LegacyCouple[];
	/** Couples dropped because a partner keeps a better one (first 50). */
	dropped: { keptLegacyId: string; legacyId: string }[];
	rowsRead: number;
	skipped: {
		/** Extra rows of a pair already read (merged: score max, since min). */
		duplicatePairRows: number;
		invalidId: number;
		/** A partner keeps a higher-score (then older) marriage. */
		playerInBetterMarriage: number;
		self: number;
	};
}

interface Candidate {
	score: number;
	since: Date | null;
	source: string;
	target: string;
}

const olderFirst = (a: Date | null, b: Date | null): number =>
	(a?.getTime() ?? Number.POSITIVE_INFINITY) -
	(b?.getTime() ?? Number.POSITIVE_INFINITY);

/** Higher score first, then the older marriage, then a stable id order. */
function better(a: Candidate, b: Candidate): number {
	return (
		b.score - a.score ||
		olderFirst(a.since, b.since) ||
		legacyPairId(a.source, a.target).localeCompare(
			legacyPairId(b.source, b.target)
		)
	);
}

/**
 * Rows of every server → one marriage per player. Rows of the same pair
 * (either way round, any server) are one couple: score max, since min, the
 * orientation of its best row. Then each player keeps their highest-score
 * (then oldest) couple; the others are dropped.
 */
export function dedupeMarriages(
	rows: readonly LegacyMarriageRow[],
	now: Date
): MarriageDedupe {
	const skipped = {
		duplicatePairRows: 0,
		invalidId: 0,
		playerInBetterMarriage: 0,
		self: 0,
	};
	const pairs = new Map<string, Candidate>();
	for (const row of rows) {
		const source = legacySteamId64(row.source);
		const target = legacySteamId64(row.target);
		if (!(source && target)) {
			skipped.invalidId += 1;
			continue;
		}
		if (source === target) {
			skipped.self += 1;
			continue;
		}
		const next: Candidate = {
			score: legacyScore(row.score),
			since: legacyTime(row.timestamp),
			source,
			target,
		};
		const key = pairOf(source, target);
		const prev = pairs.get(key);
		if (!prev) {
			pairs.set(key, next);
			continue;
		}
		skipped.duplicatePairRows += 1;
		const lead = better(prev, next) <= 0 ? prev : next;
		pairs.set(key, {
			score: Math.max(prev.score, next.score),
			since: olderFirst(prev.since, next.since) <= 0 ? prev.since : next.since,
			source: lead.source,
			target: lead.target,
		});
	}
	const taken = new Map<string, string>();
	const couples: LegacyCouple[] = [];
	const dropped: MarriageDedupe["dropped"] = [];
	for (const c of [...pairs.values()].sort(better)) {
		const legacyId = legacyPairId(c.source, c.target);
		const kept = taken.get(c.source) ?? taken.get(c.target);
		if (kept) {
			skipped.playerInBetterMarriage += 1;
			if (dropped.length < 50) {
				dropped.push({ keptLegacyId: kept, legacyId });
			}
			continue;
		}
		taken.set(c.source, legacyId);
		taken.set(c.target, legacyId);
		couples.push({
			legacyId,
			noTimestamp: c.since === null,
			score: c.score,
			since: c.since ?? now,
			sourceSteamId: c.source,
			targetSteamId: c.target,
		});
	}
	return { couples, dropped, rowsRead: rows.length, skipped };
}

/* --------------------------- against Mongo ------------------------------ */

export interface ExistingMarriage<Id, U> {
	_id: Id;
	legacyId?: unknown;
	score?: number;
	since: Date;
	sourceSteamId: string;
	sourceUserId?: U | null;
	targetSteamId: string;
	targetUserId?: U | null;
}

export interface MarriageInsert<U> {
	legacyId: string;
	score: number;
	seconds: 0;
	since: Date;
	sourceSteamId: string;
	sourceUserId?: U;
	targetSteamId: string;
	targetUserId?: U;
}

export interface MarriageMerge<Id, U> {
	_id: Id;
	/** Applied with $max (score) and $min (since): idempotent, race-safe. */
	score: number;
	/** Fields the existing couple lacks (legacyId, user refs). */
	set: { legacyId?: string; sourceUserId?: U; targetUserId?: U };
	since: Date;
}

export interface MarriagePlan<Id, U> {
	/** A partner is married to someone else in Mongo: reported, not touched. */
	conflicts: {
		legacyId: string;
		mongoLegacyId: string | null;
		player: string;
		mongoPartner: string;
	}[];
	inserts: MarriageInsert<U>[];
	merges: MarriageMerge<Id, U>[];
	unchanged: number;
}

/**
 * Deduped legacy couples against the Mongo marriages of their players. The
 * same pair already in Mongo gets score = max and since = min (seconds kept);
 * a player married to someone else in Mongo is a conflict.
 */
export function planMarriages<Id, U>(
	couples: readonly LegacyCouple[],
	existing: readonly ExistingMarriage<Id, U>[],
	userIds: ReadonlyMap<string, U>
): MarriagePlan<Id, U> {
	const byPlayer = new Map<string, ExistingMarriage<Id, U>>();
	for (const m of existing) {
		byPlayer.set(m.sourceSteamId, m);
		byPlayer.set(m.targetSteamId, m);
	}
	const plan: MarriagePlan<Id, U> = {
		conflicts: [],
		inserts: [],
		merges: [],
		unchanged: 0,
	};
	for (const c of couples) {
		const a = byPlayer.get(c.sourceSteamId);
		const b = byPlayer.get(c.targetSteamId);
		if (a && a === b) {
			const score = Math.max(a.score ?? 0, c.score);
			const since = a.since.getTime() <= c.since.getTime() ? a.since : c.since;
			const set: MarriageMerge<Id, U>["set"] = {};
			if (a.legacyId === undefined || a.legacyId === null) {
				set.legacyId = c.legacyId;
			}
			const su = userIds.get(a.sourceSteamId);
			if (!a.sourceUserId && su) {
				set.sourceUserId = su;
			}
			const tu = userIds.get(a.targetSteamId);
			if (!a.targetUserId && tu) {
				set.targetUserId = tu;
			}
			if (
				score === (a.score ?? 0) &&
				since === a.since &&
				!Object.keys(set).length
			) {
				plan.unchanged += 1;
			} else {
				plan.merges.push({ _id: a._id, score, set, since });
			}
			continue;
		}
		const other = a ?? b;
		if (other) {
			const player = a ? c.sourceSteamId : c.targetSteamId;
			plan.conflicts.push({
				legacyId: c.legacyId,
				mongoLegacyId:
					typeof other.legacyId === "string" ? other.legacyId : null,
				mongoPartner:
					other.sourceSteamId === player
						? other.targetSteamId
						: other.sourceSteamId,
				player,
			});
			continue;
		}
		const sourceUserId = userIds.get(c.sourceSteamId);
		const targetUserId = userIds.get(c.targetSteamId);
		plan.inserts.push({
			legacyId: c.legacyId,
			score: c.score,
			seconds: 0,
			since: c.since,
			sourceSteamId: c.sourceSteamId,
			targetSteamId: c.targetSteamId,
			...(sourceUserId ? { sourceUserId } : {}),
			...(targetUserId ? { targetUserId } : {}),
		});
	}
	return plan;
}

/* ----------------------------- proposals -------------------------------- */

export interface ProposalInsert<U> {
	legacyId: string;
	sourceSteamId: string;
	sourceUserId?: U;
	targetSteamId: string;
	targetUserId?: U;
}

export interface ProposalPlan<U> {
	inserts: ProposalInsert<U>[];
	rowsRead: number;
	skipped: {
		duplicate: number;
		invalidId: number;
		/** Proposer or proposed-to player is married (after this import). */
		married: number;
		self: number;
		/** The proposer already has another open proposal (one per player). */
		sourceHasProposal: number;
	};
	/** Same proposal already in Mongo. */
	unchanged: number;
}

/**
 * Legacy proposals of unmarried players only. A player keeps one open
 * proposal (titan-chat `!marry`): the one in Mongo, else the first row read.
 */
export function planProposals<U>(
	rows: readonly { source: unknown; target: unknown }[],
	married: ReadonlySet<string>,
	existingBySource: ReadonlyMap<string, readonly string[]>,
	userIds: ReadonlyMap<string, U>
): ProposalPlan<U> {
	const plan: ProposalPlan<U> = {
		inserts: [],
		rowsRead: rows.length,
		skipped: {
			duplicate: 0,
			invalidId: 0,
			married: 0,
			self: 0,
			sourceHasProposal: 0,
		},
		unchanged: 0,
	};
	const planned = new Map<string, string>();
	for (const row of rows) {
		const source = legacySteamId64(row.source);
		const target = legacySteamId64(row.target);
		if (!(source && target)) {
			plan.skipped.invalidId += 1;
			continue;
		}
		if (source === target) {
			plan.skipped.self += 1;
			continue;
		}
		if (married.has(source) || married.has(target)) {
			plan.skipped.married += 1;
			continue;
		}
		const mongo = existingBySource.get(source) ?? [];
		if (mongo.includes(target)) {
			plan.unchanged += 1;
			continue;
		}
		const mine = planned.get(source);
		if (mine === target) {
			plan.skipped.duplicate += 1;
			continue;
		}
		if (mongo.length > 0 || mine) {
			plan.skipped.sourceHasProposal += 1;
			continue;
		}
		planned.set(source, target);
		const sourceUserId = userIds.get(source);
		const targetUserId = userIds.get(target);
		plan.inserts.push({
			legacyId: legacyPairId(source, target),
			sourceSteamId: source,
			targetSteamId: target,
			...(sourceUserId ? { sourceUserId } : {}),
			...(targetUserId ? { targetUserId } : {}),
		});
	}
	return plan;
}
