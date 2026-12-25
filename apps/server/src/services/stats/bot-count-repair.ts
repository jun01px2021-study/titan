// One-time repair of the player counts saved from the launch until the fix of
// #1526 (#2043). The sampler stored people only in `players`, which counts
// everyone, so every reader took the bots off a second time.
// 1. `server_stats`: players = players + bots. First, because the charts read
//    these rows while they exist and the rollup works the hours out from them
//    again before it deletes them.
// 2. `server_stat_hours`: worked out again from the samples. Without samples,
//    from what the row itself proves: its `players` numbers were the people.
// 3. `server_stat_daily`: a peak below the repaired samples is raised.
// Every row is saved to `data_migration_backups` before it is changed and is
// only written while it still has the values that were read, so a run can be
// repeated. A marker in `data_migrations` makes a finished repair one read.
import {
	mongoose,
	ServerStatDailyModel,
	ServerStatHourModel,
	ServerStatModel,
} from "@hype/db";
import { TITAN3_LAUNCH_AT } from "@hype/db/lib/member-numbers";
import type { AnyBulkWriteOperation } from "mongodb";

import { groupSampleHours } from "./sample-rollup";
import {
	aggregateSamples,
	DAY_MS,
	HOUR_MS,
	hourStart,
	rawSamplesFrom,
} from "./samples";
import { SERVER_STAT_SLOT_MS } from "./server-stat";

export const BOT_COUNT_REPAIR_ID = "stats-bots-twice-2043";
/** The first moment whose samples were saved right (#2043). */
export const COUNTED_RIGHT_AT = new Date("2026-12-23T06:10:00.000Z");

const BATCH = 500;
const HOURS_FROM = hourStart(TITAN3_LAUNCH_AT.getTime());
const HOURS_TO = new Date(
	hourStart(COUNTED_RIGHT_AT.getTime()).getTime() + HOUR_MS
);

const SUMS = [
	"botsMax",
	"botsSum",
	"humansMax",
	"humansPosSum",
	"humansSum",
	"n",
	"playersMax",
	"playersSum",
] as const;
type Sums = Record<(typeof SUMS)[number], number>;

type ObjectId = mongoose.Types.ObjectId;

interface Sample {
	_id: ObjectId;
	bots: number;
	date: Date;
	ip: string;
	players: number;
	serverId?: ObjectId;
}

interface HourRow extends Sums {
	_id: ObjectId;
	hour: Date;
	ip: string;
	map: string;
}

interface Backup {
	_id: string;
	before: Record<string, number>;
	coll: "server_stat_daily" | "server_stat_hours" | "server_stats";
	docId: ObjectId;
	migration: string;
}

export interface BotCountReport {
	/** Rows that changed after they were read or saved: left. */
	changed: number;
	/** Daily peaks raised. */
	days: number;
	/** Hourly rows rewritten (dry run: rows with bots to look at). */
	hours: number;
	/** Hourly rows of the time with less than no people: before a dry run, after a repair. */
	hoursBelowZero: number;
	/** Hourly rows left: their right values cannot be known. */
	hoursUnknown: number;
	/** Rows that changed during this run: the next run looks again. */
	missed: number;
	/** Hourly rows repaired without samples whose peak of everyone stays as it was. */
	peaksUnknown: number;
	/** Samples rewritten (dry run: that would be). */
	samples: number;
	/** Samples with bots that this site's sampler did not write (old site): left. */
	samplesImported: number;
}

interface Options {
	/** For tests: runs between reading the rows and writing them. */
	beforeWrite?: () => Promise<unknown>;
	dryRun?: boolean;
}

const markers = () =>
	mongoose.connection.collection<{ _id: string; at: Date }>("data_migrations");
const backups = () =>
	mongoose.connection.collection<Backup>("data_migration_backups");

const backupId = (coll: Backup["coll"], docId: ObjectId) =>
	`${BOT_COUNT_REPAIR_ID}:${coll}:${docId}`;

/** The saved values of the rows a run already looked at. */
async function savedBefore(coll: Backup["coll"], ids: ObjectId[]) {
	const found = await backups()
		.find({ _id: { $in: ids.map((id) => backupId(coll, id)) } })
		.toArray();
	return new Map(found.map((b) => [String(b.docId), b.before]));
}

/** Save the old values (the first ones saved stay). */
async function save(
	coll: Backup["coll"],
	rows: { before: Record<string, number>; docId: ObjectId }[]
): Promise<void> {
	if (rows.length === 0) {
		return;
	}
	await backups().bulkWrite(
		rows.map(({ before, docId }) => ({
			updateOne: {
				filter: { _id: backupId(coll, docId) },
				update: {
					$setOnInsert: {
						before,
						coll,
						docId,
						migration: BOT_COUNT_REPAIR_ID,
					},
				},
				upsert: true,
			},
		}))
	);
}

/** This site's sampler writes whole slots, and names the server or "all". */
const isOwn = (row: Sample): boolean =>
	row.date.getTime() % SERVER_STAT_SLOT_MS === 0 &&
	(row.ip === "all" || !!row.serverId);

async function repairSamples(
	rows: Sample[],
	report: BotCountReport,
	{ beforeWrite, dryRun }: Options
): Promise<void> {
	for (let i = 0; i < rows.length; i += BATCH) {
		const batch = rows.slice(i, i + BATCH);
		// biome-ignore lint/performance/noAwaitInLoops: one batch at a time bounds the write size
		const saved = await savedBefore(
			"server_stats",
			batch.map((r) => r._id)
		);
		const todo: Sample[] = [];
		for (const row of batch) {
			const old = saved.get(String(row._id));
			if (!old || row.players === old.players) {
				todo.push(row);
			} else if (row.players !== (old.players ?? 0) + (old.bots ?? 0)) {
				report.changed += 1;
			}
		}
		if (dryRun || todo.length === 0) {
			report.samples += todo.length;
			continue;
		}
		await save(
			"server_stats",
			todo.map((r) => ({
				before: { bots: r.bots, players: r.players },
				docId: r._id,
			}))
		);
		await beforeWrite?.();
		const res = await ServerStatModel.collection.bulkWrite(
			todo.map(
				(r): AnyBulkWriteOperation => ({
					updateOne: {
						filter: { _id: r._id, bots: r.bots, players: r.players },
						update: { $set: { players: r.players + r.bots } },
					},
				})
			),
			{ ordered: false }
		);
		report.samples += res.matchedCount;
		report.missed += todo.length - res.matchedCount;
	}
}

const sumsOf = (row: Sums): Sums =>
	Object.fromEntries(SUMS.map((f) => [f, row[f]])) as Sums;

const keyOf = (hour: Date, ip: string, map: string) =>
	`${hour.getTime()}|${ip}|${map}`;

/**
 * The right values of a row whose samples are gone, all of them saved as
 * people only. The peak of everyone is known only when every sample had the
 * same number of bots.
 */
function fromRow(row: Sums, report: BotCountReport): Sums {
	const sameBots = row.botsSum === row.botsMax * row.n;
	if (!sameBots) {
		report.peaksUnknown += 1;
	}
	return {
		...sumsOf(row),
		humansMax: row.playersMax,
		humansPosSum: row.playersSum,
		humansSum: row.playersSum,
		playersMax: sameBots ? row.playersMax + row.botsMax : row.playersMax,
		playersSum: row.playersSum + row.botsSum,
	};
}

async function repairHours(
	rows: HourRow[],
	report: BotCountReport
): Promise<void> {
	const rolled = new Map(
		(await groupSampleHours(HOURS_FROM, HOURS_TO)).map((r) => [
			keyOf(r._id.hour, r._id.ip, r._id.map),
			r,
		])
	);
	const rawFrom = await rawSamplesFrom();
	const saved = await savedBefore(
		"server_stat_hours",
		rows.map((r) => r._id)
	);
	for (const row of rows) {
		const samples = rolled.get(keyOf(row.hour, row.ip, row.map));
		let target: Sums;
		if (samples && samples.n >= row.n) {
			target = sumsOf(samples);
		} else if (saved.has(String(row._id))) {
			// Repaired before, and its samples are gone since.
			continue;
		} else if (
			!samples &&
			row.hour < rawFrom &&
			row.hour.getTime() + HOUR_MS <= COUNTED_RIGHT_AT.getTime()
		) {
			target = fromRow(row, report);
		} else {
			report.hoursUnknown += 1;
			continue;
		}
		if (SUMS.every((f) => row[f] === target[f])) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: a few hundred rows, each saved before it is written
		await save("server_stat_hours", [{ before: sumsOf(row), docId: row._id }]);
		const res = await ServerStatHourModel.collection.updateOne(
			{ _id: row._id, ...sumsOf(row) },
			{ $set: target }
		);
		report.hours += res.matchedCount;
		report.missed += 1 - res.matchedCount;
	}
}

/** Raise the stored peaks of the repaired days; a peak is never lowered. */
async function repairDays(
	touched: Set<string>,
	report: BotCountReport
): Promise<void> {
	const from = new Date(
		Math.floor(TITAN3_LAUNCH_AT.getTime() / DAY_MS) * DAY_MS
	);
	const to = new Date(Math.ceil(COUNTED_RIGHT_AT.getTime() / DAY_MS) * DAY_MS);
	const peaks = await aggregateSamples<{
		_id: { day: string; ip: string };
		peak: number;
	}>({ from, to }, [
		{
			$group: {
				_id: {
					day: { $dateToString: { date: "$date", format: "%Y-%m-%d" } },
					ip: "$ip",
				},
				peak: { $max: "$humansMax" },
			},
		},
	]);
	for (const { _id, peak } of peaks) {
		if (!touched.has(`${_id.ip}|${_id.day}`)) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one row per server and day
		const stored = await ServerStatDailyModel.collection.findOne<{
			_id: ObjectId;
			peak: number;
		}>({ day: _id.day, ip: _id.ip });
		if (!stored || stored.peak >= peak) {
			continue;
		}
		await save("server_stat_daily", [
			{ before: { peak: stored.peak }, docId: stored._id },
		]);
		const res = await ServerStatDailyModel.collection.updateOne(
			{ _id: stored._id, peak: stored.peak },
			{ $set: { peak } }
		);
		report.days += res.matchedCount;
		report.missed += 1 - res.matchedCount;
	}
}

const hoursInTime = {
	hour: { $gte: HOURS_FROM, $lt: HOURS_TO },
	importSource: { $exists: false },
};

/** Null when the repair is finished. A dry run writes nothing. */
export async function repairBotCounts(
	options: Options = {}
): Promise<BotCountReport | null> {
	if (await markers().findOne({ _id: BOT_COUNT_REPAIR_ID })) {
		return null;
	}
	const report: BotCountReport = {
		changed: 0,
		days: 0,
		hours: 0,
		hoursBelowZero: 0,
		hoursUnknown: 0,
		missed: 0,
		peaksUnknown: 0,
		samples: 0,
		samplesImported: 0,
	};
	const all = await ServerStatModel.collection
		.find<Sample>(
			{
				bots: { $gt: 0 },
				date: { $gte: TITAN3_LAUNCH_AT, $lt: COUNTED_RIGHT_AT },
			},
			{ projection: { bots: 1, date: 1, ip: 1, players: 1, serverId: 1 } }
		)
		.toArray();
	const own = all.filter(isOwn);
	report.samplesImported = all.length - own.length;
	await repairSamples(own, report, options);
	const hours = await ServerStatHourModel.collection
		.find<HourRow>({ ...hoursInTime, botsSum: { $gt: 0 } })
		.toArray();
	const belowZero = () =>
		ServerStatHourModel.collection.countDocuments({
			...hoursInTime,
			humansSum: { $lt: 0 },
		});
	if (options.dryRun) {
		report.hours = hours.length;
		report.hoursBelowZero = await belowZero();
		return report;
	}
	await repairHours(hours, report);
	const dayOf = (ip: string, at: Date) =>
		`${ip}|${at.toISOString().slice(0, 10)}`;
	await repairDays(
		new Set([
			...own.map((r) => dayOf(r.ip, r.date)),
			...hours.map((r) => dayOf(r.ip, r.hour)),
		]),
		report
	);
	report.hoursBelowZero = await belowZero();
	if (report.missed === 0) {
		await markers().updateOne(
			{ _id: BOT_COUNT_REPAIR_ID },
			{ $setOnInsert: { at: new Date(), ...report } },
			{ upsert: true }
		);
	}
	return report;
}
