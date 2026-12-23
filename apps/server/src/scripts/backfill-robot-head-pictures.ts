/**
 * The picture of its own model for each robot head made before #1718
 * (services/game/items/head-pictures.ts).
 *   bun apps/server/src/scripts/backfill-robot-head-pictures.ts            dry run: lists them
 *   bun apps/server/src/scripts/backfill-robot-head-pictures.ts --write    changes them
 * Safe to run twice.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { giveHeadPictures } from "../services/game/items/head-pictures";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`backfill-robot-head-pictures: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-robot-head-pictures",
	autoIndex: false,
});

try {
	const rows = await giveHeadPictures(write);
	for (const { image, name } of rows) {
		console.log(`  ${name}: ${image}`);
	}
	console.log(`  ${rows.length} definitions`);
} finally {
	await mongoose.disconnect();
}
