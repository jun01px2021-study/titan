/**
 * Trading, gifts and the market for the robot heads and custom weapons made
 * before #1718 (services/game/items/kept-trade-flags.ts).
 *   bun apps/server/src/scripts/backfill-kept-trade-flags.ts            dry run: how many of each
 *   bun apps/server/src/scripts/backfill-kept-trade-flags.ts --write    changes them
 * Safe to run twice. Takes nothing away.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { openKeptItems } from "../services/game/items/kept-trade-flags";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`backfill-kept-trade-flags: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-kept-trade-flags",
	autoIndex: false,
});

try {
	for (const row of await openKeptItems(write)) {
		console.log(
			`  ${row.type}: definitions ${row.definitions}, copies ${row.copies}, broken ${row.broken}`
		);
	}
} finally {
	await mongoose.disconnect();
}
