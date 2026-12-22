// The parts every staff bulk action shares (#1214, forum threads, replies,
// posts and comments): run a row service for each id, one after another, and
// say in a few words why a row was left alone. One row that cannot be changed
// never holds back the rest.
import { DomainError } from "@hype/contracts/errors";
import type { ForumBulkResult } from "@hype/contracts/forum-bulk";

const SKIP_WORDS: Record<string, string> = {
	ALREADY_REMOVED: "already removed",
	CANNOT_MODIFY_SELF: "your own",
	COMMENT_NOT_FOUND: "not found",
	GUILD_ONLY: "for guild members only",
	NOT_FOUND: "not found",
	NOT_REMOVED: "not removed",
	REMOVED_BY_AUTHOR: "deleted by the author",
	THREAD_NOT_FOUND: "not found",
	THREAD_REMOVED: "removed, restore it first",
};

const TRAILING_DOT = /\.$/;

/** A refused row in a few lower case words ("already removed"). */
export function skipWords(error: DomainError): string {
	const known = SKIP_WORDS[error.code];
	if (known) {
		return known;
	}
	const text = error.message.trim().replace(TRAILING_DOT, "");
	return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Runs `step` for each id in order; a domain error skips that row only. */
export async function eachRow(
	ids: string[],
	step: (id: string) => Promise<string | null>
): Promise<ForumBulkResult> {
	const result: ForumBulkResult = { changed: [], skipped: [] };
	for (const id of ids) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one row at a time, in order, each with its own transaction
			const skip = await step(id);
			if (skip) {
				result.skipped.push({ id, why: skip });
			} else {
				result.changed.push(id);
			}
		} catch (error) {
			if (!(error instanceof DomainError)) {
				throw error;
			}
			result.skipped.push({ id, why: skipWords(error) });
		}
	}
	return result;
}
