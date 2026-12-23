/**
 * One-off (#1636): copy the comments of events, votes, workshop submissions
 * and trades into the comments of their pages, with the same ids, authors and
 * dates. See services/social/old-comments-to-pages.
 *   bun src/scripts/old-comments-to-pages.ts                      dry run: counts only
 *   bun src/scripts/old-comments-to-pages.ts --apply              copy
 *   bun src/scripts/old-comments-to-pages.ts --since=<ISO> [--apply]
 *     catch-up after the site switched; <ISO> is `startedAt` of the last copy
 * The old collections are only read. Safe to run again: a second run finds
 * nothing left to do. Prints counts only, never text or players.
 */
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import type { MovePass } from "../services/social/comments-to-posts";
import {
	comparePageComments,
	MOVED_TYPES,
	movePageComments,
} from "../services/social/old-comments-to-pages";

const apply = process.argv.includes("--apply");
const since = process.argv
	.find((arg) => arg.startsWith("--since="))
	?.slice("--since=".length);
const sinceDate = since === undefined ? null : new Date(since);
if (sinceDate && Number.isNaN(sinceDate.getTime())) {
	throw new Error(`--since is not a date: ${since}`);
}
const pass: MovePass = sinceDate
	? { mode: "catch-up", since: sinceDate }
	: { mode: "copy" };

console.log(
	`old-comments-to-pages: ${pass.mode}, ${apply ? "APPLY" : "dry run"}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-old-comments-to-pages",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});
const startedAt = new Date().toISOString();
const pages: Record<string, unknown> = {};
for (const type of MOVED_TYPES) {
	// biome-ignore lint/performance/noAwaitInLoops: one kind of page after the other
	const before = await comparePageComments(type);
	const moved = await movePageComments(type, pass, apply);
	const after = await comparePageComments(type);
	const stillToMove = apply ? await movePageComments(type, pass, false) : null;
	pages[type] = { after, before, moved, stillToMove };
}
await mongoose.disconnect();

console.log(JSON.stringify({ mode: pass.mode, pages, startedAt }, null, 2));
