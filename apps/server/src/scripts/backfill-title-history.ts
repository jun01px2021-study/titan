/**
 * One-off for #843: the past holders of each leaderboard title become the
 * owners of the title's one item, from the stored awards (daily_titles). See
 * services/titles/history-backfill.ts.
 *   bun run --cwd apps/server titles:backfill-history            plan, counts only
 *   bun run --cwd apps/server titles:backfill-history --apply    write
 * Safe to run twice: a title that is done is left alone, and one that has to
 * wait is taken by a later run. Not around 00:00 UTC, when the titles move.
 */
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { backfillTitleHistory } from "../services/titles/history-backfill";

const apply = process.argv.includes("--apply");

console.log(
	`title-history: ${apply ? "APPLY" : "plan"}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-title-history",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});
const report = await backfillTitleHistory(apply);
const after = apply ? await backfillTitleHistory(false) : null;
await mongoose.disconnect();

console.log(
	JSON.stringify(
		{
			mode: apply ? "apply" : "plan",
			...report,
			pendingAfterRun: after
				? after.counts.write + after.counts.waiting + after.counts.empty
				: undefined,
		},
		null,
		2
	)
);
process.exit(report.counts.failed > 0 ? 1 : 0);
