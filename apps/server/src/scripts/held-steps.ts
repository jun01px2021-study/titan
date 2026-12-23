/**
 * One-off for #1773: the campaign tasks on hold since 17 Dec get their right
 * rules. See services/game/challenges-contracts/held-step-rules.ts (rules) and
 * held-bonus-marks.ts (who already got the pack bonus).
 *   bun run --cwd apps/server challenges:held-steps --since=<time>
 *       dry run: the marks to add, old and new rule of each task, what stays
 *       on hold and how far the players are
 *   ... --since=<time> --apply=marks     once "a pack pays its bonus once" is live
 *   ... --since=<time> --apply=first     the boss, Sentry Busters, Black Box
 *   ... --since=<time> --apply=second    x1000 shotgun and critical tank damage,
 *       once the plugin release with Weapon_BeginTankHit runs on the MvM servers
 *   --also=<id>,<id>   held Machine Attacks contract tasks that get their old
 *       rule back too, after staff checked it against the title (`kept`)
 * In the server image: bun dist/held-steps.mjs with the same options.
 * `--since`: when commit 0aa24aad was live on every API process, like
 * 2026-12-23T19:00:00Z. Rules are refused while marks are missing. The old
 * filters go to `held_step_backups_1773` first. Safe to run twice. Progress
 * rows are never written.
 */
import { createDb, mongoose, UserChallengeModel } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { markPaidBonuses } from "../services/game/challenges-contracts/held-bonus-marks";
import {
	HELD_STEP_BACKUPS,
	HELD_STEP_GROUPS,
	updateHeldSteps,
} from "../services/game/challenges-contracts/held-step-rules";

/** 0aa24aad was committed then: it can't have been live earlier. */
const EARLIEST = Date.parse("2026-12-23T18:16:50Z");

const option = (name: string): string | undefined =>
	process.argv
		.find((arg) => arg.startsWith(`--${name}=`))
		?.slice(name.length + 3);

const since = new Date(option("since") ?? "");
if (!(since.getTime() >= EARLIEST && since.getTime() <= Date.now())) {
	console.error("--since=<ISO time 0aa24aad was live> is missing or wrong");
	process.exit(1);
}
const wanted = option("apply");
const group = HELD_STEP_GROUPS.find((name) => name === wanted) ?? null;
if (
	process.argv.includes("--apply") ||
	(wanted && !group && wanted !== "marks")
) {
	console.error("--apply is marks, first or second");
	process.exit(1);
}
const also = option("also")?.split(",") ?? [];

console.log(
	`held-steps: ${wanted ? `APPLY ${wanted}` : "dry run"}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-held-steps",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});

const marks = await markPaidBonuses(since, wanted === "marks");
const missing = marks.reduce((sum, pack) => sum + pack.toMark, 0);
const refused = group !== null && missing > 0;
const rules = await updateHeldSteps(refused ? null : group, also);
const progress = await Promise.all(
	rules.changes
		.filter((change) => change.coll === "challenges")
		.map(async ({ id, title }) => ({
			active: await UserChallengeModel.countDocuments({
				challengeId: new mongoose.Types.ObjectId(id),
				status: "active",
			}),
			completed: await UserChallengeModel.countDocuments({
				challengeId: new mongoose.Types.ObjectId(id),
				status: "completed",
			}),
			title,
		}))
);
await mongoose.disconnect();

console.log(
	JSON.stringify(
		{
			backups: wanted ? HELD_STEP_BACKUPS : undefined,
			marks,
			mode: wanted ? `apply ${wanted}` : "dry-run",
			progress,
			rules,
		},
		null,
		2
	)
);
if (refused) {
	console.error(
		`Refused: ${missing} players have no bonus mark yet. Run --apply=marks first`
	);
	process.exit(1);
}
