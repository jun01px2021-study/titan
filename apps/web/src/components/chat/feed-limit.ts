// How many lines an open channel keeps (#1819). A tab left open on a busy
// channel got a new line every few seconds for hours, and every one stayed in
// memory and on the page. The oldest lines go; "Older messages" reads them
// again. Pure helpers (feed-limit.test.ts); use-channel-feed.ts applies them.
import type { Entry } from "@/components/chat/message-groups";

/** Lines kept while the reader is at the newest one. */
export const READING_LINES = 150;
/** Lines kept while nobody looks: more, so the unread ones are still there. */
export const AWAY_LINES = 300;
/** Lines over the limit before any go, so it is not done for every line. */
export const SPARE_LINES = 50;

export interface KeptLines {
	/** Where "Older messages" reads on from; null without any message. */
	before: string | null;
	/** Ids of the lines that go. */
	dropped: string[];
	entries: Entry[];
}

const isMessage = (entry: Entry) => entry.kind === "msg";

/**
 * The newest `limit` lines, or null while there is nothing to drop. History is
 * read on from a message, so when only joins and maps are left, the last
 * message before them stays too.
 */
export function keepNewest(entries: Entry[], limit: number): KeptLines | null {
	if (entries.length <= limit + SPARE_LINES) {
		return null;
	}
	const start = entries.length - limit;
	const newest = entries.slice(start);
	const older = entries.slice(0, start);
	const oldest = newest.find(isMessage);
	const extra = oldest ? undefined : older.findLast(isMessage);
	return {
		before: (oldest ?? extra)?.id ?? null,
		dropped: older.filter((e) => e !== extra).map((e) => e.id),
		entries: extra ? [extra, ...newest] : newest,
	};
}
