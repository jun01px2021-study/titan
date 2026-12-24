/**
 * The launch of the credit part of the welcome boost (#1716): starting credits
 * and extra credits for new players (services/welcome-boost/launch-credits.ts).
 *   bun run --cwd apps/server welcome-credits:launch            dry run: counts only
 *   bun run --cwd apps/server welcome-credits:launch --write    turns it on and pays
 * Safe to run twice: nobody is paid a second time.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";
import { formatCredits } from "@hype/db/lib/wallet";

import { ENV } from "../env.server";
import { launchWelcomeCredits } from "../services/welcome-boost/launch-credits";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`welcome-credits-launch: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-welcome-credits-launch",
	autoIndex: false,
});
const r = await launchWelcomeCredits({ write });
await mongoose.disconnect();
console.log(`  new players with a running boost, not paid yet: ${r.players}`);
console.log(`  paid now: ${r.due}, $${formatCredits(r.dueCents)} in total`);
console.log(`  paid after their minutes of play: ${r.waiting}`);
console.log(`  paid before this run: ${r.already}`);
console.log(
	`✓ ${write ? `${r.paid} paid, $${formatCredits(r.paidCents)}, the setting is on` : "nothing written"}`
);
