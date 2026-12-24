// One-off, idempotent recount of the maps' rating totals (MapEntry.rating)
// from the ratings themselves (MapRating). The migration (packages/migrate)
// copies the old site's `map_ratings` rows and counts them into the map
// entries that exist at that moment; a map whose entry was made later
// (`ensureMapEntry`) starts at zero although its old ratings are there. The
// TSV importer (./legacy-ratings.ts) does not help: it keeps those rows as
// "existing" and leaves the totals alone.
//
// Per map, in one transaction (as `rateMap` in ./rating.ts writes), the
// totals become what the rows say. Totals only ever go up: a map whose
// totals count more ratings of some star than there are rows is left alone
// and reported (`ahead`). A second run finds nothing to change.
//
// What a run added is kept on the entry in the raw field `ratingRecount`, so
// `undoMapRatingTotals` takes out exactly that; ratings made since stay
// counted. With `dryRun` both count and write nothing.
//
//   cd apps/server && bun src/scripts/legacy-imports.ts map-rating-totals --target <url> [--write] [--undo]
import { MapEntryModel, MapRatingModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { ClientSession } from "mongoose";

const STARS = [1, 2, 3, 4, 5];

interface Totals {
	count: number;
	/** Ratings of 1..5 stars, in that order. */
	distribution: number[];
	sum: number;
}

interface StarRows {
	_id: { map: string; stars: number };
	n: number;
}

interface RawEntry {
	name: string;
	rating?: Partial<Totals> | null;
	/** what earlier runs of this recount added */
	ratingRecount?: Partial<Totals> | null;
}

export interface RatingTotalsReport {
	/** ratings the totals gained (dry run: would gain) */
	added: number;
	/** maps whose totals count more than there are rows: left alone */
	ahead: number;
	/** maps whose totals changed (dry run: would change) */
	changed: number;
	dryRun: boolean;
	/** ratings with stars read */
	ratings: number;
	/** maps whose totals were right already */
	unchanged: number;
	/** ratings on maps with no MapEntry (no totals to keep), and those maps */
	unlisted: { maps: number; ratings: number };
}

export interface RatingTotalsUndoReport {
	dryRun: boolean;
	/** maps whose totals were lowered again */
	maps: number;
	/** ratings taken out of the totals */
	removed: number;
}

const totalsOf = (distribution: number[]): Totals => ({
	count: distribution.reduce((a, n) => a + n, 0),
	distribution,
	sum: distribution.reduce((a, n, i) => a + n * (i + 1), 0),
});

/** Stored totals with every field there. */
const full = (t: Partial<Totals> | null | undefined): Totals => ({
	count: t?.count ?? 0,
	distribution: STARS.map((_, i) => t?.distribution?.[i] ?? 0),
	sum: t?.sum ?? 0,
});

/** `a` plus (or with sign -1, minus) `b`. */
const plus = (a: Totals, b: Totals, sign: 1 | -1 = 1): Totals => ({
	count: a.count + sign * b.count,
	distribution: a.distribution.map(
		(n, i) => n + sign * (b.distribution[i] ?? 0)
	),
	sum: a.sum + sign * b.sum,
});

/** Totals per map as the rating rows say (`mapName`: that map only). */
async function countRatings(
	mapName?: string,
	session: ClientSession | null = null
): Promise<Map<string, Totals>> {
	const rows = await MapRatingModel.aggregate<StarRows>([
		{
			$match: {
				...(mapName === undefined ? {} : { mapName }),
				stars: { $in: STARS },
			},
		},
		{ $group: { _id: { map: "$mapName", stars: "$stars" }, n: { $sum: 1 } } },
	]).session(session);
	const counts = new Map<string, number[]>();
	for (const { _id, n } of rows) {
		const list = counts.get(_id.map) ?? STARS.map(() => 0);
		list[_id.stars - 1] = n;
		counts.set(_id.map, list);
	}
	return new Map([...counts].map(([map, list]) => [map, totalsOf(list)]));
}

type Compared = { added: Totals } | "ahead" | "unchanged";

/** What the rows have over the stored totals. */
function compare(entry: RawEntry, counted: Totals): Compared {
	const added = plus(counted, full(entry.rating), -1);
	if (added.distribution.some((n) => n < 0)) {
		return "ahead";
	}
	return added.count === 0 && added.sum === 0 ? "unchanged" : { added };
}

const readEntry = (name: string, session: ClientSession) =>
	MapEntryModel.collection.findOne<RawEntry>(
		{ name },
		{ projection: { name: 1, rating: 1, ratingRecount: 1 }, session }
	);

/** Recount one map in one transaction (a rating made meanwhile retries it). */
const recountMap = (name: string): Promise<Compared> =>
	withTransaction(async (session) => {
		const entry = await readEntry(name, session);
		const counted = (await countRatings(name, session)).get(name);
		if (!(entry && counted)) {
			return "unchanged";
		}
		const result = compare(entry, counted);
		if (typeof result === "string") {
			return result;
		}
		await MapEntryModel.collection.updateOne(
			{ name },
			{
				$set: {
					rating: counted,
					ratingRecount: plus(full(entry.ratingRecount), result.added),
				},
			},
			{ session }
		);
		return result;
	});

/** Recount every map's rating totals (see the file comment). */
export async function recountMapRatingTotals({
	dryRun = false,
}: {
	dryRun?: boolean;
} = {}): Promise<RatingTotalsReport> {
	const report: RatingTotalsReport = {
		added: 0,
		ahead: 0,
		changed: 0,
		dryRun,
		ratings: 0,
		unchanged: 0,
		unlisted: { maps: 0, ratings: 0 },
	};
	const counted = await countRatings();
	const entries = new Map(
		(
			await MapEntryModel.collection
				.find<RawEntry>({}, { projection: { name: 1, rating: 1 } })
				.toArray()
		).map((e) => [e.name, e])
	);
	for (const [name, totals] of counted) {
		report.ratings += totals.count;
		const entry = entries.get(name);
		if (!entry) {
			report.unlisted.maps += 1;
			report.unlisted.ratings += totals.count;
			continue;
		}
		let result = compare(entry, totals);
		if (!dryRun && typeof result !== "string") {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per map, in order
			result = await recountMap(name);
		}
		if (typeof result === "string") {
			report[result] += 1;
		} else {
			report.changed += 1;
			report.added += result.added.count;
		}
	}
	return report;
}

/** Take what the recount added out of the totals again. A second undo finds nothing. */
export async function undoMapRatingTotals({
	dryRun = false,
}: {
	dryRun?: boolean;
} = {}): Promise<RatingTotalsUndoReport> {
	const report: RatingTotalsUndoReport = { dryRun, maps: 0, removed: 0 };
	const entries = await MapEntryModel.collection
		.find<RawEntry>(
			{ ratingRecount: { $exists: true } },
			{ projection: { name: 1, ratingRecount: 1 } }
		)
		.toArray();
	for (const { name, ratingRecount } of entries) {
		let removed = full(ratingRecount).count;
		if (!dryRun) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per map, in order
			removed = await withTransaction(async (session) => {
				const entry = await readEntry(name, session);
				if (!entry?.ratingRecount) {
					return 0;
				}
				const added = full(entry.ratingRecount);
				await MapEntryModel.collection.updateOne(
					{ name },
					{
						$set: { rating: plus(full(entry.rating), added, -1) },
						$unset: { ratingRecount: "" },
					},
					{ session }
				);
				return added.count;
			});
		}
		report.maps += 1;
		report.removed += removed;
	}
	return report;
}
