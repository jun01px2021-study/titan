/**
 * Base XP of 14 won team contracts the website refused (#1990): pay it once per
 * player and run (services/game/economy/contract-payback.ts).
 *   bun apps/server/src/scripts/pay-refused-contracts.ts --max <XP> [--write]
 * A dry run without --write. --max stops a run that would pay more than that.
 * Safe to run twice: a reward is paid once. Prints counts, no players.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { payRefusedContracts } from "../services/game/economy/contract-payback";

const { values } = parseArgs({
	options: { max: { type: "string" }, write: { type: "boolean" } },
});
const write = values.write === true;
const maxXp = Number(values.max);
if (!(maxXp > 0)) {
	console.error("--max <XP> is needed");
	process.exit(2);
}

console.log(
	`pay-refused-contracts: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-pay-refused-contracts",
	autoCreate: false,
	autoIndex: false,
});
try {
	const r = await payRefusedContracts({ maxXp, write });
	console.log(
		`${write ? "paid" : "to pay"}: ${r.players} players, ${r.rewards} rewards, ${r.xp} XP, ${r.levels} level-ups (${r.wins} refused wins found)`
	);
	console.log(
		`  skipped: ${r.paidBefore} paid before, ${r.unclear} wins with a closed or unknown run, ${r.noProfile} without a profile, ${r.failed} failed`
	);
	process.exitCode = r.failed > 0 ? 1 : 0;
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
