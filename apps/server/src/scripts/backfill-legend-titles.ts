/**
 * Titles of the Legends (#1715): credit every player who already helped beat
 * a Legend, from the damage records: its contract is marked finished and its
 * title given (services/challenges/legend-credit.ts).
 *   bun apps/server/src/scripts/backfill-legend-titles.ts            dry run: counts only
 *   bun apps/server/src/scripts/backfill-legend-titles.ts --write    credits them
 * Safe to run twice or to stop half way: each contract and title is given once
 * per player. Prints counts by Legend number, never a name.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { creditLegendHelpers } from "../services/challenges/legend-credit";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`backfill-legend-titles: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-legend-titles",
	autoIndex: false,
});

try {
	const rows = await creditLegendHelpers({ write });
	for (const row of rows) {
		console.log(
			`  Legend ${row.slot}: ${row.helpers} helped, ${row.finished} had the contract finished, ${row.held} held the title, ${row.titles} titles ${write ? "given" : "to give"}`
		);
	}
	const total = rows.reduce((n, row) => n + row.titles, 0);
	console.log(
		`✓ ${rows.length} beaten Legends, ${total} titles ${write ? "given" : "to give"}`
	);
} finally {
	await mongoose.disconnect();
}
