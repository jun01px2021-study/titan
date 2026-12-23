/**
 * The launch of the welcome boost (#1716): +50% XP for new and returning
 * players (services/welcome-boost/launch.ts).
 *   bun run --cwd apps/server welcome-boost:launch            dry run: counts only
 *   bun run --cwd apps/server welcome-boost:launch --write    turns it on and gives it
 * `--write` also gives a full boost, from now, to everyone whose first join or
 * return was in the last 7 days. Safe to run twice.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { launchWelcomeBoost } from "../services/welcome-boost/launch";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`welcome-boost-launch: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, { appName: "hype-welcome-boost-launch", autoIndex: false });
const r = await launchWelcomeBoost({ write });
await mongoose.disconnect();
console.log(
	`  launch ${r.launch.toISOString()}, ${r.joined} players in 7 days`
);
console.log(`  new ${r.new}`);
console.log(`  returning ${r.returning}, ${r.unknown} of them without a date`);
console.log(
	`  no boost: ${r.played} played within the break, ${r.already} have one already, ${r.noAccount} without an account`
);
console.log(
	`✓ ${write ? `${r.written} boosts given, the setting is on` : "nothing written"}`
);
