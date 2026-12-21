// Backfill of item levels (#851) on copies granted before item levels: every
// copy of a definition that has a level range, and no level yet, gets one
// server roll inside that range, the same roll a grant makes today
// (./levels.ts). Covered: inventory rows, open held rows (a game, giveaway,
// lottery or mystery box holds the copy) and active market listing
// snapshots. A gift parcel's copies get theirs when they are unwrapped
// (missingLevels in the item gateway).
//
// Rerunnable: only rows that still have no level are read and written (the
// write filter repeats the check, so a copy is never rerolled, even next to
// live traffic), and nothing else on the row changes (not even `updatedAt`).
// A dry run (the default) reads only. Every write can be listed for a backup
// (`onFill`) and undone with `revertItemLevels`.
import {
	type ItemLevelRange,
	itemLevelRange,
} from "@hype/contracts/item-schema";
import {
	BankItemModel,
	InventoryItemModel,
	MarketListingModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";

import { rollLevelIn } from "./levels";

/** Where a copy sits: an inventory row, an open held row, a listing snapshot. */
export type LevelTarget = "held" | "inventory" | "listed";

/** One copy's backfilled level. `id` is the row's (or the listing's) `_id`. */
export interface LevelFill {
	id: string;
	level: number;
	target: LevelTarget;
}

export interface LevelDefRow {
	_id: unknown;
	maxLevel?: number | null;
	minLevel?: number | null;
	name?: string | null;
	type?: string | null;
}

export interface CopyRow {
	_id: unknown;
	itemId: unknown;
	level?: unknown;
}

type Rng = (min: number, maxExclusive: number) => number;

/** No stored level 1..100: missing, null or anything else (a stray 0). */
export const NO_LEVEL = { $not: { $gte: 1, $lte: 100 } } as const;

/** An active listing whose snapshot can take a level (legacy rows may have none). */
const LISTED = { snapshot: { $type: "object" }, status: "active" } as const;

const BATCH = 500;
const TARGETS: readonly LevelTarget[] = ["inventory", "held", "listed"];
const COPY_MODELS = {
	held: BankItemModel,
	inventory: InventoryItemModel,
	listed: MarketListingModel,
} as const;

/** The level range of every definition that has one, keyed by id. */
export function levelRanges(
	defs: readonly LevelDefRow[]
): Map<string, ItemLevelRange> {
	const ranges = new Map<string, ItemLevelRange>();
	for (const def of defs) {
		const range = itemLevelRange(def);
		if (range) {
			ranges.set(String(def._id), range);
		}
	}
	return ranges;
}

const hasLevel = (level: unknown) =>
	typeof level === "number" && level >= 1 && level <= 100;

/**
 * A roll for each copy that has no level and whose definition has a range.
 * Copies with a level, or of a definition without a range, are left out.
 */
export function planLevelFills(
	rows: readonly CopyRow[],
	ranges: ReadonlyMap<string, ItemLevelRange>,
	target: LevelTarget,
	rng?: Rng
): LevelFill[] {
	return rows.flatMap((row) => {
		const range = ranges.get(String(row.itemId));
		return range && !hasLevel(row.level)
			? [{ id: String(row._id), level: rollLevelIn(range, rng), target }]
			: [];
	});
}

export interface UnlevelledDefinition {
	copies: number;
	id: string;
	name: string;
	type: string;
}

/**
 * Definitions without a level range that players hold copies of, most held
 * first: their copies stay without a level until staff give them a range in
 * the item editor (and the backfill runs again).
 */
export function unlevelledDefinitions(
	defs: readonly LevelDefRow[],
	copies: ReadonlyMap<string, number>
): UnlevelledDefinition[] {
	return defs
		.filter((def) => !itemLevelRange(def))
		.map((def) => ({
			copies: copies.get(String(def._id)) ?? 0,
			id: String(def._id),
			name: def.name ?? "",
			type: def.type ?? "",
		}))
		.filter((def) => def.copies > 0)
		.sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name));
}

export interface LevelBackfillReport {
	definitions: { withRange: number; withoutRange: number };
	/** Copies given a level by this run (0 on a dry run). */
	levelled: Record<LevelTarget, number>;
	/** Copies of ranged definitions found with no level (before this run). */
	missing: Record<LevelTarget, number>;
	/** Inventory copies of definitions with no range (they keep no level). */
	unlevelled: {
		copies: number;
		definitions: number;
		top: UnlevelledDefinition[];
	};
	write: boolean;
}

export interface LevelBackfillOptions {
	batchSize?: number;
	/** Called with each batch before it is written (a backup). */
	onFill?: (fills: readonly LevelFill[]) => void | Promise<void>;
	rng?: Rng;
	write: boolean;
}

/** One target's query and write: rows still without a level, by definition. */
function targetOf(target: LevelTarget, itemIds: readonly string[]) {
	const itemId = { $in: itemIds };
	if (target === "listed") {
		return {
			async *rows(): AsyncGenerator<CopyRow> {
				const cursor = MarketListingModel.find(
					{ itemId, ...LISTED, "snapshot.level": NO_LEVEL },
					{ _id: 1, itemId: 1, "snapshot.level": 1 }
				)
					.lean<{ _id: unknown; itemId: unknown; snapshot?: CopyRow }[]>()
					.cursor();
				for await (const row of cursor) {
					yield {
						_id: row._id,
						itemId: row.itemId,
						level: row.snapshot?.level,
					};
				}
			},
			write: (fills: readonly LevelFill[]) =>
				MarketListingModel.bulkWrite(
					fills.map((f) => ({
						updateOne: {
							filter: { _id: f.id, ...LISTED, "snapshot.level": NO_LEVEL },
							timestamps: false,
							update: { $set: { "snapshot.level": f.level } },
						},
					})),
					{ ordered: false }
				),
		};
	}
	const model = target === "held" ? BankItemModel : InventoryItemModel;
	const open = target === "held" ? { deleted: false } : {};
	return {
		rows: (): AsyncIterable<CopyRow> =>
			(model as typeof InventoryItemModel)
				.find(
					{ ...open, itemId, level: NO_LEVEL },
					{ _id: 1, itemId: 1, level: 1 }
				)
				.lean<CopyRow[]>()
				.cursor(),
		write: (fills: readonly LevelFill[]) =>
			(model as typeof InventoryItemModel).bulkWrite(
				fills.map((f) => ({
					updateOne: {
						filter: { ...open, _id: f.id, level: NO_LEVEL },
						// Not an edit of the copy: keep `updatedAt`.
						timestamps: false,
						update: { $set: { level: f.level } },
					},
				})),
				{ ordered: false }
			),
	};
}

/** Inventory copies per definition id, for the definitions in `ids`. */
async function inventoryCopies(ids: readonly string[]) {
	const counts = await InventoryItemModel.aggregate<{
		_id: unknown;
		n: number;
	}>([
		// An aggregate is not cast: match the stored ObjectIds.
		{
			$match: {
				itemId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) },
			},
		},
		{ $group: { _id: "$itemId", n: { $sum: 1 } } },
	]);
	return new Map(counts.map((c) => [String(c._id), c.n]));
}

/** Give every copy of a levelled definition that has no level its one roll. */
export async function backfillItemLevels(
	options: LevelBackfillOptions
): Promise<LevelBackfillReport> {
	const size = options.batchSize ?? BATCH;
	const defs = await StoreItemModel.find(
		{},
		{ maxLevel: 1, minLevel: 1, name: 1, type: 1 }
	).lean<LevelDefRow[]>();
	const ranges = levelRanges(defs);
	const ids = [...ranges.keys()];
	const zero = () => ({ held: 0, inventory: 0, listed: 0 });
	const missing = zero();
	const levelled = zero();
	for (const target of TARGETS) {
		const t = targetOf(target, ids);
		let batch: CopyRow[] = [];
		const flush = async () => {
			const fills = planLevelFills(batch, ranges, target, options.rng);
			batch = [];
			missing[target] += fills.length;
			if (!options.write || fills.length === 0) {
				return;
			}
			await options.onFill?.(fills);
			const res = await t.write(fills);
			levelled[target] += res.modifiedCount;
		};
		// biome-ignore lint/performance/noAwaitInLoops: one bounded batch at a time, in cursor order
		for await (const row of t.rows()) {
			batch.push(row);
			if (batch.length >= size) {
				await flush();
			}
		}
		await flush();
	}
	const noRange = defs
		.filter((d) => !ranges.has(String(d._id)))
		.map((d) => String(d._id));
	const unlevelled = unlevelledDefinitions(
		defs,
		await inventoryCopies(noRange)
	);
	return {
		definitions: { withRange: ranges.size, withoutRange: noRange.length },
		levelled,
		missing,
		unlevelled: {
			copies: unlevelled.reduce((sum, d) => sum + d.copies, 0),
			definitions: unlevelled.length,
			top: unlevelled.slice(0, 20),
		},
		write: options.write,
	};
}

const perTarget = (counts: Record<LevelTarget, number>) =>
	TARGETS.map((t) => `${t} ${counts[t]}`).join(", ");

/** The run's one summary line (the script prints it; staff paste it). */
export function levelBackfillLine(report: LevelBackfillReport): string {
	const { definitions: defs, unlevelled } = report;
	const done = report.write
		? `levelled ${perTarget(report.levelled)}`
		: "nothing written";
	const top = unlevelled.top
		.slice(0, 5)
		.map((d) => `${d.name || d.id} ${d.copies}`)
		.join(", ");
	const keep =
		unlevelled.definitions > 0
			? `; ${unlevelled.copies} copies of ${unlevelled.definitions} held definitions without a range keep no level (${top}${unlevelled.definitions > 5 ? ", ..." : ""})`
			: "";
	return `item level backfill${report.write ? "" : " (dry run)"}: missing ${perTarget(report.missing)}; ${done}; ${defs.withRange} definitions with a range, ${defs.withoutRange} without${keep}`;
}

/**
 * Undo a backfill from its backup: unset each level that still holds the
 * backfilled value (a copy re-levelled since keeps its new level).
 */
export async function revertItemLevels(
	fills: readonly LevelFill[]
): Promise<Record<LevelTarget, number>> {
	const reverted = { held: 0, inventory: 0, listed: 0 };
	for (const target of TARGETS) {
		const mine = fills.filter((f) => f.target === target);
		for (let at = 0; at < mine.length; at += BATCH) {
			const chunk = mine.slice(at, at + BATCH);
			const field = target === "listed" ? "snapshot.level" : "level";
			const ops = chunk.map((f) => ({
				updateOne: {
					filter: { _id: f.id, [field]: f.level },
					timestamps: false,
					update: { $unset: { [field]: 1 } },
				},
			}));
			const model = COPY_MODELS[target] as typeof InventoryItemModel;
			// biome-ignore lint/performance/noAwaitInLoops: one bounded batch at a time
			const res = await model.bulkWrite(ops, { ordered: false });
			reverted[target] += res.modifiedCount;
		}
	}
	return reverted;
}
