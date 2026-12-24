/**
 * The server and the classes of MvM runs that were saved before #1893
 * (services/stats/mission-run-fill.ts).
 *   bun apps/server/src/scripts/backfill-mission-runs.ts            dry run: how many rows
 *   bun apps/server/src/scripts/backfill-mission-runs.ts --write    fills them
 * Safe to run twice. Changes no value that is there.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { fillMissionRuns } from "../services/stats/mission-run-fill";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`backfill-mission-runs: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-mission-runs",
	autoIndex: false,
});

try {
	const filled = await fillMissionRuns(write);
	console.log(
		`  server: ${filled.runServers} rows of finished runs, ${filled.waveServers} rows of waves`
	);
	console.log(`  classes: ${filled.classes} rows of finished runs`);
} finally {
	await mongoose.disconnect();
}
