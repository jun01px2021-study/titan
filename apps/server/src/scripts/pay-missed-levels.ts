/**
 * Level-up rewards missed when several levels came at once (#1701): pay every
 * level its credits and its chest (services/game/economy/levelup-payback.ts).
 *   bun apps/server/src/scripts/pay-missed-levels.ts --until <ISO time>
 *     --max <dollars> [--skip <userId,userId>] [--write]
 * A dry run without --write: counts, and the average total. --until is the
 * moment the fix was live. --max stops a run that would pay more than that.
 * Safe to run twice: a level is paid back once. Prints counts, no players.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";
import { formatCredits, toCents } from "@hype/db/lib/wallet";

import { ENV } from "../env.server";
import { payMissedLevels } from "../services/game/economy/levelup-payback";

const { values } = parseArgs({
	options: {
		max: { type: "string" },
		skip: { type: "string" },
		until: { type: "string" },
		write: { type: "boolean" },
	},
});
const write = values.write === true;
const until = new Date(values.until ?? "");
const max = Number(values.max);
if (Number.isNaN(until.getTime()) || !(max > 0)) {
	console.error("--until <ISO time> and --max <dollars> are both needed");
	process.exit(2);
}

console.log(
	`pay-missed-levels: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-pay-missed-levels",
	autoCreate: false,
	autoIndex: false,
});
try {
	const r = await payMissedLevels({
		maxCents: toCents(max),
		skip: (values.skip ?? "").split(",").filter(Boolean),
		until,
		write,
	});
	console.log(
		`${write ? "paid" : "to pay"}: ${r.players} players, ${r.levels} levels, ${write ? "" : "about "}$${formatCredits(r.cents)}, ${r.levels} chests, ${r.notified} notifications`
	);
	console.log(
		`  ${r.levelsPaidBefore} levels paid before, ${r.skipped} players left out, ${r.noProfile} without a profile, ${r.failed} failed`
	);
	process.exitCode = r.failed > 0 ? 1 : 0;
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
