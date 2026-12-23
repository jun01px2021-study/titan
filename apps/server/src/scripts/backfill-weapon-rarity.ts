/**
 * Rarity by stats for the custom weapons kept before #1656
 * (services/game/items/weapon-rarities.ts).
 *   bun apps/server/src/scripts/backfill-weapon-rarity.ts            dry run: the old and new rarity of each weapon
 *   bun apps/server/src/scripts/backfill-weapon-rarity.ts --write    changes them
 * Safe to run twice. Takes nothing away.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { rateKeptWeapons } from "../services/game/items/weapon-rarities";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`backfill-weapon-rarity: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-weapon-rarity",
	autoIndex: false,
});

try {
	for (const row of await rateKeptWeapons(write)) {
		const left = row.left ? `, left alone: ${row.left}` : "";
		console.log(
			`  ${row.name}: ${row.was} -> ${row.now}, copies ${row.copies}${left}`
		);
	}
} finally {
	await mongoose.disconnect();
}
