/**
 * The Acrylic Swords of the old site become custom weapons, so the loadout can
 * give them (#1650, services/inventory/titan-weapons-convert.ts).
 *   bun apps/server/src/scripts/convert-titan-weapons.ts            dry run: copies and owners of each
 *   bun apps/server/src/scripts/convert-titan-weapons.ts --write    changes them
 * Every copy keeps its serial, history and owner. Safe to run twice.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { convertTitanWeapons } from "../services/inventory/titan-weapons-convert";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`convert-titan-weapons: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-convert-titan-weapons",
	autoIndex: false,
});

try {
	for (const row of await convertTitanWeapons(write)) {
		console.log(
			row.left
				? `  ${row.name}: left alone, ${row.left}`
				: `  ${row.name}: copies ${row.copies}, owners ${row.owners}, changed now ${row.armed}, ready ${row.ready}, for sale ${row.listed}`
		);
	}
} finally {
	await mongoose.disconnect();
}
