/**
 * Count-only pass of the retention sweep: prints per rule how many rows are
 * past their period, how many a hold keeps and how many a deleting run would
 * remove, or close (open support tickets, bug reports and player reports with
 * no reply for 12 months, the idle_* rules, in their own rows and column),
 * plus the profiles that still have lastIp. A rule that fails is named and
 * the script ends with an error; the counts of the others are still printed.
 * Reads only, whatever RETENTION_MODE says, and builds no indexes.
 *   bun run --cwd apps/server retention:count
 */
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { RetentionRunError, runRetention } from "../services/retention/sweep";

/** The counts of the rules that did not fail; the script then exits with 1. */
function whatStillRan(error: unknown) {
	if (!(error instanceof RetentionRunError)) {
		throw error;
	}
	console.error(error.message);
	process.exitCode = 1;
	return error.report;
}

console.log(`retention:count: target ${describeMongoUrl(ENV.DATABASE_URL)}`);
await createDb(ENV, {
	appName: "hype-retention-count",
	autoCreate: false,
	autoIndex: false,
});
try {
	const report = await runRetention({ mode: "count" }).catch(whatStillRan);
	if ("collections" in report) {
		console.table(
			report.collections.map((c) => ({
				rule: c.rule,
				collection: c.collection,
				cutoff: c.cutoff,
				held: c.held,
				"older than cutoff": c.older,
				"would delete": c.wouldDelete,
				"would close": c.wouldClose,
				...c.dependents,
			}))
		);
		const { holds, lastIp } = report;
		if (holds) {
			console.log(
				`holds: ${holds.activeBans} active bans, ${holds.openTickets} open tickets, ${holds.players} players held`
			);
		}
		if (lastIp) {
			console.log(`profiles with lastIp: ${lastIp.remaining}`);
		}
	}
} finally {
	await mongoose.disconnect();
}
