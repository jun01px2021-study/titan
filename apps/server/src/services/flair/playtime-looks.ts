// The one-time job `playtime-looks` (#438): nine looks were free after a number
// of hours on Titan servers. They are sold in the Shop now, and hours give
// nothing any more. A player got such a look the next time they opened their
// flair, so many who had the hours never did: this gives each of them the looks
// their hours had earned, as unlock rows.
//
// Such a row is never turned into a copy (FREE_LOOK_ROWS): hours are easy to
// farm with a second account, and a copy could be sold or traded like a bought
// one. The row counts as owned (./ownership.ts), so its player wears the look.
//
// Only players with an account who were here since hours could earn a look
// (HOURS_SINCE): old accounts nobody uses get no pile of items.
import {
	FlairUnlockModel,
	mongoose,
	ProfileModel,
	ServerPlaytimeModel,
} from "@hype/db";

/** `data_migrations` marker of the job. */
export const PLAYTIME_LOOKS_ID = "playtime-looks-438";

/** The day the first look could be earned by hours. */
export const HOURS_SINCE = new Date("2026-11-30T00:00:00Z");

/** The hours each look asked for. History: no look is given by hours now. */
export const HOURS_OF_LOOK: Readonly<Record<string, number>> = {
	"backdrop-folded-steel": 500,
	"backdrop-spectrum": 100,
	"banner-spectrum": 750,
	"effect-embers": 200,
	"frame-dashed": 25,
	"hat-sprout": 10,
	"hat-tricorne": 250,
	"hat-ushanka": 50,
	"hat-wizard": 1000,
};

/** Matches the unlock rows of these looks that nobody paid for. */
export const FREE_LOOK_ROWS = {
	itemId: { $in: Object.keys(HOURS_OF_LOOK) },
	priceCents: { $not: { $gt: 0 } },
};

/** The same rule for a row that was read. */
export const isFreeLookRow = (row: {
	itemId: string;
	priceCents?: number | null;
}): boolean => Object.hasOwn(HOURS_OF_LOOK, row.itemId) && !row.priceCents;

const SECONDS_PER_HOUR = 3600;
const LEAST_SECONDS =
	Math.min(...Object.values(HOURS_OF_LOOK)) * SECONDS_PER_HOUR;

/** Players read at once. */
const PAGE = 500;

type ObjectId = mongoose.Types.ObjectId;

interface PlaytimeRow {
	_id: ObjectId;
	steamId: string;
	total: number;
}

export interface PlaytimeLooksReport {
	/** Looks given now; one a player had already is not counted. */
	given: number;
	/** Players who had the hours for at least one look. */
	players: number;
}

/** Those of `steamIds` with an account that was used since HOURS_SINCE. */
async function activeOf(steamIds: string[]): Promise<ReadonlySet<string>> {
	const rows = await ProfileModel.find(
		{
			$or: [
				{ lastPlayedAt: { $gte: HOURS_SINCE } },
				{ lastSeenWebAt: { $gte: HOURS_SINCE } },
			],
			steamId: { $in: steamIds },
			userId: { $exists: true },
		},
		{ steamId: 1 }
	).lean<{ steamId: string }[]>();
	return new Set(rows.map((row) => row.steamId));
}

/** The looks of one page of players; a look they have already stays as it is. */
async function giveTo(rows: readonly PlaytimeRow[]): Promise<number> {
	const ops = rows.flatMap(({ steamId, total }) =>
		Object.entries(HOURS_OF_LOOK)
			.filter(([, hours]) => total >= hours * SECONDS_PER_HOUR)
			.map(([itemId]) => ({
				updateOne: {
					filter: { itemId, steamId },
					update: {
						$setOnInsert: { createdAt: new Date(), source: "playtime" },
					},
					upsert: true,
				},
			}))
	);
	if (ops.length === 0) {
		return 0;
	}
	const result = await FlairUnlockModel.bulkWrite(ops, { ordered: false });
	return result.upsertedCount;
}

/**
 * Gives every player the looks their hours had earned, once: a marker in
 * `data_migrations`, written last. A run that stops half way starts over, and
 * the unique (steamId, itemId) row keeps every look given once. Null: the
 * marker says it is done.
 */
export async function givePlaytimeLooksOnce(): Promise<PlaytimeLooksReport | null> {
	const markers = mongoose.connection.collection<
		PlaytimeLooksReport & { _id: string; at: Date }
	>("data_migrations");
	if (await markers.findOne({ _id: PLAYTIME_LOOKS_ID })) {
		return null;
	}
	const report: PlaytimeLooksReport = { given: 0, players: 0 };
	let after: ObjectId | null = null;
	for (;;) {
		// biome-ignore lint/performance/noAwaitInLoops: page after page, each a few small queries
		const rows: PlaytimeRow[] = await ServerPlaytimeModel.find(
			{
				total: { $gte: LEAST_SECONDS },
				...(after ? { _id: { $gt: after } } : {}),
			},
			{ steamId: 1, total: 1 }
		)
			.sort({ _id: 1 })
			.limit(PAGE)
			.lean<PlaytimeRow[]>();
		const active = await activeOf(rows.map((row) => row.steamId));
		const players = rows.filter((row) => active.has(row.steamId));
		report.given += await giveTo(players);
		report.players += players.length;
		after = rows.at(-1)?._id ?? null;
		if (rows.length < PAGE) {
			break;
		}
	}
	await markers.updateOne(
		{ _id: PLAYTIME_LOOKS_ID },
		{ $setOnInsert: { ...report, at: new Date() } },
		{ upsert: true }
	);
	return report;
}
