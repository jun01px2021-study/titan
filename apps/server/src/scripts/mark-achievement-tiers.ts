/**
 * Achievement coins (#343): note the coins every player of Titan 3 has now
 * (services/achievements/tiers.ts), so nobody is told about them. Run it once
 * right after the deploy, and again right after a backfill that raises player
 * numbers (kills, hours, posts and so on).
 *   bun apps/server/src/scripts/mark-achievement-tiers.ts            dry run: counts only
 *   bun apps/server/src/scripts/mark-achievement-tiers.ts --write    notes them
 * One player at a time, with a pause as long as each one took. Safe to run
 * twice: one row per player and coin (a unique index). Tells nobody anything
 * and takes nothing away.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { markAllTiers } from "../services/achievements/catch-up";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`mark-achievement-tiers: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-mark-achievement-tiers",
	autoIndex: false,
});

try {
	const { failed, marked, players } = await markAllTiers(
		new AbortController().signal,
		{ write }
	);
	console.log(
		`✓ ${players} players, ${marked} coins ${write ? "noted" : "to note"}, ${failed} failed`
	);
} finally {
	await mongoose.disconnect();
}
