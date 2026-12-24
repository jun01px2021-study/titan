/**
 * Moves the old patch notes and the in-game news into the one list of updates
 * (#1962, services/updates/move.ts). Sends nothing to anybody, and the old
 * lists stay as they are.
 *   bun apps/server/src/scripts/move-updates.ts            dry run: counts only
 *   bun apps/server/src/scripts/move-updates.ts --write    moves them
 *   ... --list    also prints the date and title of every in-game news item
 * In the server image: env-from-files bun dist/move-updates.mjs [--write]
 * Safe to run twice: the second run changes only what changed in the old lists.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose, ServerNewsModel } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { moveToUpdates } from "../services/updates/move";

const { values } = parseArgs({
	options: { list: { type: "boolean" }, write: { type: "boolean" } },
});
const write = values.write === true;

console.log(
	`move-updates: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-move-updates",
	autoCreate: false,
	autoIndex: false,
});
if (values.list) {
	const items = await ServerNewsModel.find({})
		.sort({ startsAt: 1 })
		.select("startsAt title")
		.lean();
	for (const { startsAt, title } of items) {
		console.log(`  ${startsAt.toISOString().slice(0, 10)}  ${title}`);
	}
}
const result = await moveToUpdates({ write });
await mongoose.disconnect();
console.log(JSON.stringify(result));
if (write && result.missing.length > 0) {
	console.error(`${result.missing.length} records were not moved`);
	process.exitCode = 1;
}
