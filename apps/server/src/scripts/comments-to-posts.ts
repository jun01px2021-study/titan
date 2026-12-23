/**
 * One-off (#1416): copy the feed comments and their likes into the posts, as
 * replies with the same ids. See services/social/comments-to-posts.
 *   bun src/scripts/comments-to-posts.ts                      dry run: counts only
 *   bun src/scripts/comments-to-posts.ts --apply              copy
 *   bun src/scripts/comments-to-posts.ts --since=<ISO> [--apply]
 *     catch-up after the site switched; <ISO> is `startedAt` of the last copy
 * The old collections are only read. Safe to run again: a second run finds
 * nothing left to do. Prints counts only, never text or players.
 */
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	compareSides,
	type MovePass,
	moveComments,
} from "../services/social/comments-to-posts";

const apply = process.argv.includes("--apply");
const since = process.argv
	.find((arg) => arg.startsWith("--since="))
	?.slice("--since=".length);
const sinceDate = since ? new Date(since) : null;
if (sinceDate && Number.isNaN(sinceDate.getTime())) {
	throw new Error(`--since is not a date: ${since}`);
}
const pass: MovePass = sinceDate
	? { mode: "catch-up", since: sinceDate }
	: { mode: "copy" };

console.log(
	`comments-to-posts: ${pass.mode}, ${apply ? "APPLY" : "dry run"}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-comments-to-posts",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});
const startedAt = new Date().toISOString();
const before = await compareSides();
const moved = await moveComments(pass, apply);
const after = await compareSides();
const left = apply ? await moveComments(pass, false) : null;
await mongoose.disconnect();

console.log(
	JSON.stringify(
		{ after, before, mode: pass.mode, moved, startedAt, stillToMove: left },
		null,
		2
	)
);
