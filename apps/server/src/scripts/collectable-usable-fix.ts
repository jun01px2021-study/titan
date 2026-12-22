/**
 * One-off for #821: copies of a usable item that carry a collectable tier
 * (Titanium Reanimator, Holy Dr. Trager Ticket...) become the plain item they
 * were made from, and the bad definitions are retired. See
 * services/inventory/collectable-usable-fix.ts.
 *   bun run --cwd apps/server items:collectable-fix            dry run
 *   bun run --cwd apps/server items:collectable-fix --apply    write
 *   bun run --cwd apps/server items:collectable-fix --revert   undo the write
 * Each changed document is first copied into `data_migration_backups`
 * (migration "collectable-usable-821"). Safe to run twice.
 */
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	COLLECTABLE_FIX_ID,
	fixCollectableUsable,
	revertCollectableFix,
} from "../services/inventory/collectable-usable-fix";

const apply = process.argv.includes("--apply");
const revert = process.argv.includes("--revert");
const mode = (apply && "APPLY") || (revert && "REVERT") || "dry run";

console.log(
	`collectable-fix: ${mode}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-collectable-fix",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});
if (revert) {
	const restored = await revertCollectableFix();
	await mongoose.disconnect();
	console.log(JSON.stringify({ mode: "revert", restored }, null, 2));
	process.exit(0);
}
const report = await fixCollectableUsable(apply);
const after = apply ? await fixCollectableUsable(false) : null;
await mongoose.disconnect();

console.log(
	JSON.stringify(
		{
			backups: apply ? COLLECTABLE_FIX_ID : undefined,
			chemistry: report.chemistry,
			mode: apply ? "apply" : "dry-run",
			pendingAfterRun: after ? after.totals.fixableCopies : undefined,
			totals: report.totals,
			written: report.written,
		},
		null,
		2
	)
);
// One line per bad definition: what it is, its base and what it holds.
for (const row of report.rows) {
	console.log(
		[
			`${row.quality} ${row.name}`,
			`[${row.type}/${row.function}]`,
			row.baseId
				? `-> ${row.baseQuality} ${row.baseName} ${row.baseId}`
				: `-> ${row.problem}`,
			`copies ${row.inventoryQty} (rows ${row.inventoryRows}) bank ${row.bankRows}`,
			`owners ${row.owners} listings ${row.listings} loadout ${row.loadoutSlots} buyOrders ${row.buyOrders}`,
			row.retired ? "retired" : "",
		]
			.filter(Boolean)
			.join("  ")
	);
}
