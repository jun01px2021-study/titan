/**
 * Machine Attacks bonus XP that won episodes did not get (#1789): pay it once
 * per player and finish (services/game/economy/episode-payback.ts).
 *   bun apps/server/src/scripts/pay-episode-bonus.ts --max <XP> [--write] < list
 * The list comes from the server logs, one episode per line:
 * {"at":"<ISO time>","map":"...","server":"...","players":["<SteamID64>"]}.
 * A dry run without --write. --max stops a run that would pay more than that.
 * Safe to run twice: a finish is paid once. Prints counts, no players.
 */
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";
import { formatCredits } from "@hype/db/lib/wallet";

import { ENV } from "../env.server";
import {
	parseFinishes,
	payEpisodeBonus,
} from "../services/game/economy/episode-payback";

const { values } = parseArgs({
	options: { max: { type: "string" }, write: { type: "boolean" } },
});
const write = values.write === true;
const maxXp = Number(values.max);
if (!(maxXp > 0)) {
	console.error("--max <XP> is needed");
	process.exit(2);
}

const finishes = parseFinishes(await text(process.stdin));
console.log(
	`pay-episode-bonus: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}, ${finishes.length} finishes in the list`
);
await createDb(ENV, {
	appName: "hype-pay-episode-bonus",
	autoCreate: false,
	autoIndex: false,
});
try {
	const r = await payEpisodeBonus({ finishes, maxXp, write });
	console.log(
		`${write ? "paid" : "to pay"}: ${r.players} players, ${r.finishes} finishes, ${r.xp} XP`
	);
	console.log(
		`  level-ups: ${r.levels}, with ${write ? "" : "about "}$${formatCredits(r.cents)} and ${r.levels} chests; ${r.medals} reach a career medal`
	);
	console.log(
		`  skipped: ${r.alreadyPaid} have the bonus, ${r.paidBefore} paid late before, ${r.noProfile} without a profile, ${r.failed} failed; the records could not settle ${r.unsettled}`
	);
	process.exitCode = r.failed > 0 ? 1 : 0;
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
