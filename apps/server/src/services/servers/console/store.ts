// Where console lines are kept and read (titantf/titan#1748). Every line of a
// server gets the next number; a batch is one document. Kept: the newest
// `CONSOLE_KEEP_LINES` lines per server, none older than `CONSOLE_KEEP_DAYS`
// days (a TTL index). Every read is by server and number, with a limit.
import {
	CONSOLE_KEEP_LINES,
	CONSOLE_RECENT_LINES,
	type ConsoleFeedPart,
	type ConsoleFilter,
	type ConsoleHistory,
	type ConsoleKind,
	type ConsoleLine,
	consoleLineMatches,
} from "@hype/contracts/server-console";
import {
	type mongoose,
	ServerConsoleBatchModel,
	ServerConsoleModel,
} from "@hype/db";
import type { ServerConsoleBody } from "@hype/game-contract";

import { classifyConsoleLine } from "./classify";
import { cleanConsoleLine } from "./clean";

type Id = mongoose.Types.ObjectId | string;

/** A cleaned line, before it has a number. */
export type NewConsoleLine = Pick<ConsoleLine, "by" | "kind" | "t" | "text">;

/** Old lines are deleted once per this many new ones. */
const PRUNE_EVERY = 500;
/** A reader this far behind starts again at the newest lines. */
const FAR_BEHIND = 2000;
const BATCHES_PER_READ = 500;
/** More numbers than one batch ever has. */
const BATCH_SPAN = 500;
/** An answer is looked for in this many batches, none older than this. */
const PRINTED_BATCHES = 50;
const PRINTED_MS = 60_000;
/** How long a number without its lines yet may hold back the ones after it. */
const HOLE_WAIT_MS = 3000;
const HISTORY_BATCHES = 100;
/** History looks through at most this many lines per request. */
const HISTORY_SCAN = 10_000;
const HISTORY_MATCHES = 300;

const WATCH_MS = 20_000;
const WATCH_RENEW_MS = 10_000;
/** How long a feed collects lines: while staff watch, and otherwise. */
const NEXT_WATCHED_MS = 1500;
const NEXT_IDLE_MS = 5000;

/* ---------------------------------- write --------------------------------- */

/** Take the next `count` numbers; null when this batch was already stored. */
async function takeNumbers(
	serverId: Id,
	count: number,
	batchId: string | null,
	now: Date
) {
	const take = () =>
		ServerConsoleModel.findOneAndUpdate(
			{ serverId, ...(batchId ? { lastBatch: { $ne: batchId } } : {}) },
			{
				$inc: { lineSeq: count },
				...(batchId ? { $set: { lastAt: now, lastBatch: batchId } } : {}),
			},
			{ returnDocument: "after" }
		).lean();
	const taken = await take();
	if (taken) {
		return taken;
	}
	if (await ServerConsoleModel.exists({ serverId })) {
		return null;
	}
	await ServerConsoleModel.updateOne(
		{ serverId },
		{ $setOnInsert: { serverId } },
		{ upsert: true }
	);
	return await take();
}

/** Store lines that are cleaned already. Null: this batch was stored before. */
async function appendLines(
	serverId: Id,
	lines: readonly NewConsoleLine[],
	now: Date,
	batchId: string | null = null
) {
	const state = await takeNumbers(serverId, lines.length, batchId, now);
	if (!state || lines.length === 0) {
		return state;
	}
	const last = state.lineSeq;
	const first = last - lines.length + 1;
	try {
		await ServerConsoleBatchModel.create({
			at: now,
			first,
			last,
			lines: lines.map(({ by, kind, t, text }) => ({
				...(by ? { by } : {}),
				k: kind,
				t,
				x: text,
			})),
			serverId,
		});
	} catch (error) {
		// Let the same batch in when the feed sends it again.
		if (batchId) {
			await ServerConsoleModel.updateOne(
				{ lastBatch: batchId, serverId },
				{ $set: { lastBatch: "" } }
			);
		}
		throw error;
	}
	if (
		Math.floor(last / PRUNE_EVERY) !== Math.floor((first - 1) / PRUNE_EVERY)
	) {
		await ServerConsoleBatchModel.deleteMany({
			last: { $lte: last - CONSOLE_KEEP_LINES },
			serverId,
		});
	}
	return state;
}

/** Store one batch of a server's feed, cleaned; says when to send the next. */
export async function recordConsoleBatch(
	serverId: Id,
	{ batchId, dropped, lines }: ServerConsoleBody,
	now = new Date()
): Promise<{ nextMs: number }> {
	const kept = lines.flatMap(({ s, t }): NewConsoleLine[] => {
		const text = cleanConsoleLine(s);
		return text.trim()
			? // A clock that is wrong does not write lines in the future.
				[{ ...classifyConsoleLine(text), t: Math.min(t, now.getTime()) }]
			: [];
	});
	if (dropped > 0) {
		kept.push({
			kind: "other",
			t: now.getTime(),
			text: `… Lines left out because the server printed too much at once: ${dropped}.`,
		});
	}
	const state =
		(await appendLines(serverId, kept, now, batchId)) ??
		(await ServerConsoleModel.findOne({ serverId }).lean());
	const watched = (state?.watchedUntil?.getTime() ?? 0) > now.getTime();
	return { nextMs: watched ? NEXT_WATCHED_MS : NEXT_IDLE_MS };
}

/** Add lines of the console itself: a command that was sent, its answer. */
export async function addConsoleLines(
	serverId: Id,
	lines: readonly { by?: string; text: string }[],
	now = new Date()
): Promise<void> {
	await appendLines(
		serverId,
		lines.map(({ by, text }) => ({
			by,
			kind: "commands" as const,
			t: now.getTime(),
			text: cleanConsoleLine(text),
		})),
		now
	);
}

/* ---------------------------------- read ---------------------------------- */

/**
 * Whether the server printed all these lines itself in the last minute, in
 * this order. Lines that staff or this module added do not count.
 */
export async function wasJustPrinted(
	serverId: Id,
	raw: readonly string[],
	now = new Date()
): Promise<boolean> {
	const wanted = raw
		.map((line) => cleanConsoleLine(line).trim())
		.filter((line) => line);
	const batches = await ServerConsoleBatchModel.find({ serverId })
		.sort({ last: -1 })
		.limit(PRINTED_BATCHES)
		.lean<StoredBatch[]>();
	const since = now.getTime() - PRINTED_MS;
	let found = 0;
	for (const batch of batches.reverse()) {
		if (batch.at.getTime() < since) {
			continue;
		}
		for (const line of batch.lines) {
			if (line.k !== "commands" && line.x?.trim() === wanted[found]) {
				found += 1;
			}
		}
	}
	return wanted.length > 0 && found >= wanted.length;
}

interface StoredBatch {
	at: Date;
	first: number;
	last: number;
	lines: { by?: string | null; k: string; t: number; x?: string | null }[];
}

const linesOf = (batch: StoredBatch): ConsoleLine[] =>
	batch.lines.map((line, i) => ({
		...(line.by ? { by: line.by } : {}),
		kind: line.k as ConsoleKind,
		seq: batch.first + i,
		t: line.t,
		text: line.x ?? "",
	}));

/**
 * The lines after number `after`, oldest first. A batch whose number was taken
 * but whose lines are not stored yet holds the later ones back for a moment,
 * so a reader never jumps over it.
 */
export async function readLinesAfter(
	serverId: Id,
	after: number,
	now = new Date()
): Promise<{ cursor: number; lines: ConsoleLine[] }> {
	const batches = await ServerConsoleBatchModel.find({
		last: { $gt: after },
		serverId,
	})
		.sort({ last: 1 })
		.limit(BATCHES_PER_READ)
		.lean<StoredBatch[]>();
	const lines: ConsoleLine[] = [];
	let cursor = after;
	for (const batch of batches) {
		const hole = batch.first > cursor + 1;
		if (hole && now.getTime() - batch.at.getTime() < HOLE_WAIT_MS) {
			break;
		}
		lines.push(...linesOf(batch).filter((line) => line.seq > after));
		cursor = batch.last;
	}
	return { cursor, lines };
}

/** New lines of one server; `after` null = the newest ones. */
async function readPart(
	serverId: string,
	after: number | null,
	state: { lastAt?: Date | null; lineSeq: number } | undefined,
	now: Date
): Promise<ConsoleFeedPart> {
	const newest = state?.lineSeq ?? 0;
	const behind = after === null ? 0 : newest - after;
	const gap = behind < 0 || behind > FAR_BEHIND;
	const restart = after === null || gap;
	const from = restart ? Math.max(0, newest - CONSOLE_RECENT_LINES) : after;
	const read =
		newest === from
			? { cursor: from, lines: [] }
			: await readLinesAfter(
					serverId,
					from,
					// Older holes are for good: only a live reader waits for them.
					restart ? new Date(now.getTime() + HOLE_WAIT_MS) : now
				);
	return {
		...read,
		gap,
		seenAt: state?.lastAt?.toISOString() ?? null,
		serverId,
	};
}

/** What is new on these servers. The cursors match the ids by position. */
export async function readConsoleFeed(
	serverIds: readonly string[],
	after: readonly (number | null)[],
	now = new Date()
): Promise<ConsoleFeedPart[]> {
	const states = await ServerConsoleModel.find({
		serverId: { $in: serverIds },
	}).lean();
	const byId = new Map(states.map((s) => [String(s.serverId), s]));
	return await Promise.all(
		serverIds.map((id, i) => readPart(id, after[i] ?? null, byId.get(id), now))
	);
}

/** Tell the feeds that staff watch, so they send more often. */
export async function markConsoleWatched(
	serverIds: readonly string[],
	now = new Date()
): Promise<void> {
	await ServerConsoleModel.updateMany(
		{
			serverId: { $in: serverIds },
			watchedUntil: { $not: { $gt: new Date(now.getTime() + WATCH_RENEW_MS) } },
		},
		{ $set: { watchedUntil: new Date(now.getTime() + WATCH_MS) } }
	);
}

/** Older lines that pass the filter, looking back from number `before`. */
export async function readConsoleHistory(
	serverId: Id,
	before: number | null,
	filter: ConsoleFilter
): Promise<ConsoleHistory> {
	const found: ConsoleLine[] = [];
	let upTo = before ?? Number.MAX_SAFE_INTEGER;
	let scanned = 0;
	while (scanned < HISTORY_SCAN && found.length < HISTORY_MATCHES) {
		// biome-ignore lint/performance/noAwaitInLoops: each read starts where the last one ended
		const batches = await ServerConsoleBatchModel.find({
			first: { $lt: upTo },
			last: { $lt: upTo + BATCH_SPAN },
			serverId,
		})
			.sort({ last: -1 })
			.limit(HISTORY_BATCHES)
			.lean<StoredBatch[]>();
		if (batches.length === 0) {
			return { before: null, lines: found.reverse() };
		}
		for (const batch of batches) {
			if (scanned >= HISTORY_SCAN || found.length >= HISTORY_MATCHES) {
				break;
			}
			const lines = linesOf(batch).filter((line) => line.seq < upTo);
			found.push(
				...lines.filter((line) => consoleLineMatches(line, filter)).reverse()
			);
			scanned += batch.lines.length;
			upTo = batch.first;
		}
	}
	return { before: upTo > 1 ? upTo : null, lines: found.reverse() };
}
