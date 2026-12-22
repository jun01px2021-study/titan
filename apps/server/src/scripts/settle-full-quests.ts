/**
 * One-off for #1434: daily contracts at or over their goal that never
 * completed (progress imported from Titan 2) are completed, paid once and
 * their slots freed. See services/game/quests-law/settle-full.ts.
 *   bun run --cwd apps/server quests:settle-full            dry run (count)
 *   bun run --cwd apps/server quests:settle-full --apply    complete and pay
 * Safe to run twice: a second run finds nothing left to pay.
 */
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
// Side effect: registers the reward handlers (battle pass XP) the payments use.
import "../services/game";
import { settleFullQuests } from "../services/game/quests-law/settle-full";

const apply = process.argv.includes("--apply");

console.log(
	`settle-full-quests: ${apply ? "APPLY" : "dry run"}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-settle-full-quests",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});
const report = await settleFullQuests(apply);
const after = apply ? await settleFullQuests(false) : null;
await mongoose.disconnect();

console.log(
	JSON.stringify(
		{
			...report,
			// No player ids in the output: it ends up in logs and on the issue.
			failed: report.failed.map((f) => f.error),
			mode: apply ? "apply" : "dry-run",
			stillFull: after?.full,
		},
		null,
		2
	)
);
process.exit(report.failed.length > 0 ? 1 : 0);
