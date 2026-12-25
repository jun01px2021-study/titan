// All-time play of every map (player-seconds, bots excluded), by lower-case
// BSP name, and since when it counts. Two sources that never overlap:
// - map_days.sampleSeconds: the days the first titan.tf servers recorded,
//   2021 to 2025. Nothing adds to them any more;
// - the servers' 5-minute player samples (../stats/samples.ts), from the day
//   today's servers record.
import type { MapRows } from "@hype/contracts/maps";
import { MapDayModel } from "@hype/db";

import { aggregateSamples } from "../stats/samples";
import { SERVER_STAT_SLOT_MS } from "../stats/server-stat";
import { DAY_MS, dayAt, dayKey } from "./keys";

/** One stretch of days with recorded play (`YYYY-MM-DD`). */
type Recorded = MapRows["recorded"][number];

/** What one map was played, and between which days it was seen. */
interface MapSpan {
	from: string;
	seconds: number;
	to: string;
}

/** The days of the first servers, per map. */
export type OldPlay = ReadonlyMap<string, MapSpan>;

export interface PlayTotals {
	/** Oldest first; empty when nothing was ever recorded. */
	recorded: Recorded[];
	seconds: Map<string, number>;
}

const SLOT_SECONDS = SERVER_STAT_SLOT_MS / 1000;

/** What the first servers recorded for each map. */
export async function loadOldPlay(): Promise<OldPlay> {
	const rows = await MapDayModel.aggregate<MapSpan & { _id: string }>([
		{ $match: { sampleSeconds: { $gt: 0 } } },
		{
			$group: {
				_id: "$mapName",
				from: { $min: "$day" },
				seconds: { $sum: "$sampleSeconds" },
				to: { $max: "$day" },
			},
		},
	]);
	return new Map(rows.map(({ _id, ...span }) => [_id, span]));
}

/**
 * The stretches of time with recorded play: the first servers' days and the
 * samples since `samplesFrom` (still going on), as one when they touch.
 */
export function recordedSpans(
	old: Iterable<MapSpan>,
	samplesFrom: string | null
): Recorded[] {
	const spans = [...old];
	const [from] = spans.map((span) => span.from).sort();
	const to = spans
		.map((span) => span.to)
		.sort()
		.at(-1);
	const today = samplesFrom ? [{ from: samplesFrom, to: null }] : [];
	if (!(from && to)) {
		return today;
	}
	const nextDay = dayKey(dayAt(to).getTime() + DAY_MS);
	return samplesFrom && samplesFrom <= nextDay
		? [{ from: from < samplesFrom ? from : samplesFrom, to: null }]
		: [{ from, to }, ...today];
}

/** Every map's player-seconds since play is recorded. */
export async function loadPlayTotals(old: OldPlay): Promise<PlayTotals> {
	// "all" rows are the whole network's, not one server's.
	const rows = await aggregateSamples<{
		_id: string;
		from: Date;
		humans: number;
	}>({ ip: { $ne: "all" }, map: { $nin: ["", "-", null] } }, [
		{
			$group: {
				_id: { $toLower: "$map" },
				from: { $min: "$date" },
				humans: { $sum: "$humansPosSum" },
			},
		},
	]);
	const seconds = new Map([...old].map(([key, span]) => [key, span.seconds]));
	for (const row of rows) {
		const known = seconds.get(row._id) ?? 0;
		seconds.set(row._id, known + row.humans * SLOT_SECONDS);
	}
	const [firstDay = null] = rows.map((row) => dayKey(row.from)).sort();
	return {
		recorded: recordedSpans(old.values(), firstDay),
		seconds,
	};
}
