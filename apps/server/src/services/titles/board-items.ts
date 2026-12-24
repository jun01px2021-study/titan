// Board titles as items (#945, #843): each title of the day and each region
// owner title is ONE title item (a store item with a `leaderboard.*` key)
// that moves to each new holder. When the title changes hands it leaves the
// old holder (grants.ts `revokeGrant`, history event "revoked") and the same
// copy, with its serial, goes to the new one through `ensureGrant`
// (./one-item.ts), with its one "New title" note. The item's history is the
// owner history; ./history-backfill.ts wrote the holders from before it.
// Nothing here equips a title: the player chooses to wear one.
//
// The item follows the latest period that has started. It stays with its
// holder until the next award writes a row (so the minutes between 00:00 UTC
// and the award run move nothing, and a player who wins again keeps their
// copy), and goes to nobody while the title rests: nobody reached the
// minimum, or staff took it away (revoke.ts also takes the copy back at once).
//
// daily_titles stays the record that the titles page, the board and the XP
// boost read (holders.ts): a region owner earns the boost while holding the
// title, worn or not.
//
// `runBoardTitleSync` runs after each scheduled award (award.ts) and every 15
// minutes with the role titles (role-sync.ts). Its first complete run is the
// backfill: silent grants to the current holders (they were shown the title
// already), then a `data_migrations` marker. Later runs notify.
import { earnedTitleKey } from "@hype/contracts/title-keys";
import {
	ALL_TITLES,
	regionOfTitle,
	TITLE_TONE_HEX,
	titleDef,
} from "@hype/contracts/titles-catalog";
import { DailyTitleModel, mongoose, TitleGrantModel } from "@hype/db";

import { logEvent } from "../../lib/request-log";
import {
	ensureGrant,
	ensureTitleDefinition,
	revokeGrant,
	type TitleDefinitionInput,
} from "./grants";
import { DAY_MS } from "./periods";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;

/** `TitleGrant.source` of a board title grant made after the backfill. */
export const BOARD_SOURCE = "titles-board";
/** `TitleGrant.source` of a silent grant of the one-time backfill. */
export const BOARD_BACKFILL_SOURCE = "titles-board-backfill";
/** The grants of the title's one item; a grant staff made is a copy of its own. */
export const OWN_SOURCES: readonly string[] = [
	BOARD_SOURCE,
	BOARD_BACKFILL_SOURCE,
];

/** `data_migrations` marker written when the backfill has run in full. */
export const BOARD_TITLE_BACKFILL_ID = "titles-board-backfill";

/**
 * How far back the latest row of a title is looked for. A week's row starts
 * at most 7 days ago; anything older means the award job stopped, and then
 * nobody keeps the item.
 */
const LOOKBACK_MS = 14 * DAY_MS;

/**
 * The title key of a board title id: "leaderboard.daily.gift-giver" for a
 * title of the day, "leaderboard.region.sea" for a region owner. Null for an
 * id the catalogue does not know.
 */
export function boardTitleKey(titleId: string): string | null {
	const region = regionOfTitle(titleId);
	if (region) {
		return earnedTitleKey("leaderboard", "region", region);
	}
	return titleDef(titleId)?.period === "day"
		? earnedTitleKey("leaderboard", "daily", titleId)
		: null;
}

/** The title items of the board titles: the chip's short name and tone. */
export const BOARD_TITLE_DEFINITIONS: readonly TitleDefinitionInput[] =
	ALL_TITLES.flatMap((def) => {
		const key = boardTitleKey(def.id);
		return key
			? [{ color: TITLE_TONE_HEX[def.tone], key, text: def.name }]
			: [];
	});

/** Every board title key. */
export const BOARD_TITLE_KEYS: readonly string[] = BOARD_TITLE_DEFINITIONS.map(
	(def) => def.key
);

/** Make the board title items that do not exist yet. */
export async function ensureBoardTitleDefinitions(): Promise<void> {
	for (const def of BOARD_TITLE_DEFINITIONS) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of items, made once
		await ensureTitleDefinition(def);
	}
}

interface LatestRow {
	/** The title id. */
	_id: string;
	revokedAt?: Date | null;
	userId?: ObjectId | null;
}

/**
 * Who keeps each board title item now: the holder of the title's latest
 * started row, unless that row rests or was revoked. Key → user id.
 */
export async function boardHolders(
	now: Date,
	session: ClientSession | null = null
): Promise<Map<string, string>> {
	const rows = await DailyTitleModel.aggregate<LatestRow>([
		{
			$match: {
				startsAt: { $gt: new Date(now.getTime() - LOOKBACK_MS), $lte: now },
			},
		},
		{ $sort: { startsAt: -1, awardedAt: -1 } },
		{
			$group: {
				_id: "$titleId",
				revokedAt: { $first: "$revokedAt" },
				userId: { $first: "$userId" },
			},
		},
	]).session(session);
	const holders = new Map<string, string>();
	for (const row of rows) {
		const key = boardTitleKey(row._id);
		if (key && row.userId && !row.revokedAt) {
			holders.set(key, String(row.userId));
		}
	}
	return holders;
}

interface HeldGrant {
	key: string;
	source: string;
	userId: ObjectId;
}

interface Change {
	key: string;
	op: "grant" | "revoke";
	userId: string;
}

/**
 * Revokes first (the item leaves the old holder), then grants. A grant made
 * elsewhere (staff by hand) is never taken back.
 */
export function boardChanges(
	holders: ReadonlyMap<string, string>,
	held: readonly HeldGrant[]
): Change[] {
	const holding = new Set(held.map((g) => `${g.key}:${String(g.userId)}`));
	const revokes: Change[] = held.flatMap((grant): Change[] => {
		const keep = holders.get(grant.key) === String(grant.userId);
		return keep || !OWN_SOURCES.includes(grant.source)
			? []
			: [{ key: grant.key, op: "revoke", userId: String(grant.userId) }];
	});
	const grants: Change[] = [...holders].flatMap(([key, userId]): Change[] =>
		holding.has(`${key}:${userId}`) ? [] : [{ key, op: "grant", userId }]
	);
	return [...revokes, ...grants];
}

export interface BoardTitleSyncResult {
	/** Grant or revoke that threw (logged; the next run tries again). */
	failed: number;
	granted: number;
	/** Grants skipped because the title item does not exist. */
	missing: number;
	revoked: number;
}

export interface BoardSyncOptions {
	now?: Date;
	signal?: AbortSignal;
	/** Grant without a notification (the backfill). */
	silent?: boolean;
	/** `TitleGrant.source` of new grants. Default "titles-board". */
	source?: string;
}

async function applyChange(
	change: Change,
	options: BoardSyncOptions,
	result: BoardTitleSyncResult
): Promise<void> {
	if (change.op === "revoke") {
		if (await revokeGrant({ key: change.key, userId: change.userId })) {
			result.revoked += 1;
		}
		return;
	}
	const grant = await ensureGrant({
		key: change.key,
		oneItem: OWN_SOURCES,
		silent: options.silent ?? false,
		source: options.source ?? BOARD_SOURCE,
		userId: change.userId,
	});
	if (grant.status === "granted") {
		result.granted += 1;
	} else if (grant.status === "missing") {
		result.missing += 1;
	}
}

/**
 * Move each board title item to whoever holds the title now. One grant or
 * revoke at a time, each in its own transaction; a failure is logged and
 * counted, and the rest carry on. Idempotent.
 */
export async function reconcileBoardTitles(
	options: BoardSyncOptions = {}
): Promise<BoardTitleSyncResult> {
	const now = options.now ?? new Date();
	const [holders, held] = await Promise.all([
		boardHolders(now),
		TitleGrantModel.find(
			{ key: { $in: [...BOARD_TITLE_KEYS] }, removedAt: { $type: "null" } },
			{ key: 1, source: 1, userId: 1 }
		).lean<HeldGrant[]>(),
	]);
	const result: BoardTitleSyncResult = {
		failed: 0,
		granted: 0,
		missing: 0,
		revoked: 0,
	};
	for (const change of boardChanges(holders, held)) {
		if (options.signal?.aborted) {
			break;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction at a time, revokes before grants
			await applyChange(change, options, result);
		} catch (error) {
			result.failed += 1;
			logEvent(
				"warn",
				{
					action: "titles.board_sync_failed",
					key: change.key,
					op: change.op,
					userId: change.userId,
				},
				error
			);
		}
	}
	return result;
}

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

/** The markers of one-time jobs (also ./history-backfill.ts). */
export const migrationMarkers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/** Whether the one-time backfill has run in full. */
export async function boardTitlesBackfilled(): Promise<boolean> {
	const marker = await migrationMarkers().findOne(
		{ _id: BOARD_TITLE_BACKFILL_ID },
		{ projection: { _id: 1 } }
	);
	return marker !== null;
}

/**
 * Make the board title items, then move each to its holder. The first run
 * is the backfill (silent, source "titles-board-backfill"); once it got
 * through with no failure and without being stopped the marker is written
 * and later runs notify.
 */
export async function runBoardTitleSync({
	now = new Date(),
	signal,
}: {
	now?: Date;
	signal?: AbortSignal;
} = {}): Promise<BoardTitleSyncResult & { backfill: boolean }> {
	await ensureBoardTitleDefinitions();
	const backfill = !(await boardTitlesBackfilled());
	const result = await reconcileBoardTitles({
		now,
		signal,
		silent: backfill,
		source: backfill ? BOARD_BACKFILL_SOURCE : BOARD_SOURCE,
	});
	if (backfill && result.failed === 0 && !signal?.aborted) {
		await migrationMarkers().updateOne(
			{ _id: BOARD_TITLE_BACKFILL_ID },
			{ $setOnInsert: { at: new Date(), changed: result.granted } },
			{ upsert: true }
		);
	}
	return { ...result, backfill };
}
