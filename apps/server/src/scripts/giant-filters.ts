/**
 * One-off for #812, once plugin release plugins-v3.1.0.210 (giants by TF2's
 * flag or size) is loaded on the MvM servers: stored giant rules ("robot name
 * contains Giant / Super / Major / Colonel / Titan") become `target.giant`,
 * and the giant tasks paused on 17 Dec (#776) get their rule back. See
 * services/game/challenges-contracts/giant-filters.ts.
 *   bun run --cwd apps/server challenges:giant-filters            dry run
 *   bun run --cwd apps/server challenges:giant-filters --apply    write
 * Each original filter is first copied into `giant_filter_backups_812`.
 * Safe to run twice: a second run changes nothing. Progress is not touched.
 */
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	GIANT_FILTER_BACKUPS,
	type GiantFilterReport,
	migrateGiantFilters,
} from "../services/game/challenges-contracts/giant-filters";

const apply = process.argv.includes("--apply");

console.log(
	`giant-filters: ${apply ? "APPLY" : "dry run"}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-giant-filters",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});
const report = await migrateGiantFilters(apply);
const after = apply ? await migrateGiantFilters(false) : null;
await mongoose.disconnect();

const sum = (r: GiantFilterReport, key: "rewrite" | "unpause"): number =>
	Object.values(r.counts).reduce((total, c) => total + c[key], 0);

console.log(
	JSON.stringify(
		{
			backups: apply ? GIANT_FILTER_BACKUPS : undefined,
			changedMeanwhile: report.changedMeanwhile,
			counts: report.counts,
			mode: apply ? "apply" : "dry-run",
			pendingAfterRun: after
				? sum(after, "rewrite") + sum(after, "unpause")
				: undefined,
			stillPaused: report.stillPaused,
			toRewrite: sum(report, "rewrite"),
			toUnpause: sum(report, "unpause"),
			unpaused: report.unpaused,
			written: report.written,
		},
		null,
		2
	)
);
