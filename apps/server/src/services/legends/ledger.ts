// The Legends contribution ledger (#870), write side: the fold hands the
// deltas it applies to the pool to `writeLegendLedger` before it deletes
// them, in the same transaction. A delta is either pending (and not in the
// ledger) or folded (and in the ledger), never both, so a re-run of the fold
// finds nothing left to count and a retried transaction starts over from the
// same pending rows. Deltas dropped by the fold (they came after the final
// blow, or the boss was already beaten) are not contributions and stay out.
//
// Deltas are batched per bucket (`legendLedgerBucket`): one `$inc` upsert per
// player, kind, code, UTC minute and source, so the table grows with play
// minutes and not with hits.
//
// A row with a `key` (healing prevented, ./heal-prevented.ts) is its own
// bucket (`key:<key>`) and is written with `$setOnInsert` only, so the same
// key never counts twice, whatever runs again.
import {
	type LegendLedgerKind,
	legendLedgerKind,
	legendLedgerMinute,
} from "@hype/contracts/legends-ledger";
import { LegendLedgerModel, type mongoose } from "@hype/db";

type Id = mongoose.Types.ObjectId;

/** Where a delta came from, as stored on it (every field may be missing). */
export interface LegendDeltaSource {
	className?: string | null;
	map?: string | null;
	mode?: string | null;
	serverId?: Id | null;
	team?: string | null;
	weapon?: string | null;
}

/** A pending delta as the fold reads it (the ledger fields are optional). */
export interface LegendLedgerDelta {
	_id: Id;
	/** The event's time; the row's id time for rows from before #870. */
	at?: Date | null;
	code?: string | null;
	delta: number;
	/** Unique per thing counted: the row is its own bucket, written once. */
	key?: string | null;
	kind?: string | null;
	src?: LegendDeltaSource | null;
	steamId: string | null;
	units?: number | null;
	userId: Id | null;
}

/** One ledger bucket of a boss and what the fold adds to it. */
export interface LegendLedgerBucket {
	amount: number;
	bucket: string;
	events: number;
	fields: {
		className: string | null;
		code: string | null;
		kind: LegendLedgerKind;
		map: string | null;
		minute: Date;
		mode: string | null;
		serverId: Id | null;
		steamId: string | null;
		team: string | null;
		userId: Id | null;
		weapon: string | null;
	};
	/** A keyed bucket: written once (`$setOnInsert`), never added to. */
	keyed: boolean;
	units: number;
}

/**
 * The deltas a fold applies to the pool (pure): none for a boss beaten
 * before, up to and including the final blow when this fold beat it, else all.
 */
export function legendRowsApplied<T>(
	start: { beatenAt: Date | null },
	rows: readonly T[],
	beatenRow: T | null
): T[] {
	if (start.beatenAt) {
		return [];
	}
	if (beatenRow === null) {
		return [...rows];
	}
	return rows.slice(0, rows.indexOf(beatenRow) + 1);
}

const text = (v: unknown): string | null =>
	typeof v === "string" && v !== "" ? v : null;

/** A delta's bucket fields (pure). */
function fieldsOf(row: LegendLedgerDelta): LegendLedgerBucket["fields"] {
	const src = row.src ?? {};
	const hasPlayer = Boolean(row.steamId);
	return {
		className: text(src.className),
		code: text(row.code),
		kind: legendLedgerKind(row.kind, row.delta, hasPlayer),
		map: text(src.map),
		minute: legendLedgerMinute(row.at ?? row._id.getTimestamp()),
		mode: text(src.mode),
		serverId: src.serverId ?? null,
		steamId: hasPlayer ? row.steamId : null,
		team: text(src.team),
		userId: hasPlayer ? row.userId : null,
		weapon: text(src.weapon),
	};
}

/** The bucket key: every field but the boss, in a fixed order. */
export function legendLedgerBucket(f: LegendLedgerBucket["fields"]): string {
	return [
		f.minute.toISOString(),
		f.steamId ?? "",
		f.kind,
		f.code ?? "",
		f.serverId ? String(f.serverId) : "",
		f.map ?? "",
		f.mode ?? "",
		f.className ?? "",
		f.weapon ?? "",
		f.team ?? "",
	].join("|");
}

/** Batch deltas into buckets (pure), in first-seen order; a key counts once. */
export function legendLedgerBuckets(
	rows: readonly LegendLedgerDelta[]
): LegendLedgerBucket[] {
	const out = new Map<string, LegendLedgerBucket>();
	for (const row of rows) {
		const fields = fieldsOf(row);
		const key = text(row.key);
		const bucket = key ? `key:${key}` : legendLedgerBucket(fields);
		if (key && out.has(bucket)) {
			continue;
		}
		const sum = out.get(bucket) ?? {
			amount: 0,
			bucket,
			events: 0,
			fields,
			keyed: Boolean(key),
			units: 0,
		};
		sum.amount += row.delta;
		sum.events += 1;
		sum.units += Number.isFinite(row.units) ? Number(row.units) : 0;
		out.set(bucket, sum);
	}
	return [...out.values()];
}

/** Add the deltas a fold applied to the boss's ledger, in its transaction. */
export async function writeLegendLedger(
	bossId: Id,
	rows: readonly LegendLedgerDelta[],
	session: mongoose.ClientSession
): Promise<number> {
	const buckets = legendLedgerBuckets(rows);
	if (buckets.length === 0) {
		return 0;
	}
	await LegendLedgerModel.bulkWrite(
		buckets.map((b) => ({
			updateOne: {
				filter: { bossId, bucket: b.bucket },
				update: b.keyed
					? {
							$setOnInsert: {
								...b.fields,
								amount: b.amount,
								events: b.events,
								units: b.units,
							},
						}
					: {
							$inc: { amount: b.amount, events: b.events, units: b.units },
							$setOnInsert: b.fields,
						},
				upsert: true,
			},
		})),
		{ ordered: false, session }
	);
	return buckets.length;
}
