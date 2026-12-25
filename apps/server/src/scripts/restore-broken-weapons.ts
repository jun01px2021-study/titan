/**
 * Brings back the kept MvM weapons that were deleted when they broke, before
 * 23 Dec 2026 13:30 UTC (#1599, services/game/items/broken-restore.ts). Each
 * one goes to the player who had it, with its own number and stats, as Broken.
 *   bun run --cwd apps/server items:restore-broken            dry run: counts only
 *   bun run --cwd apps/server items:restore-broken --write    puts them back
 * In the server image: env-from-files bun dist/restore-broken-weapons.mjs [--write]
 * Safe to run twice: a weapon that is back is left alone. Prints no names or
 * SteamIDs.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	LEFT_OUT,
	restoreBrokenWeapons,
} from "../services/game/items/broken-restore";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;
const say = (line: string) => console.log(`restore-broken-weapons: ${line}`);

say(`target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`);
await createDb(ENV, {
	appName: "hype-restore-broken-weapons",
	autoCreate: false,
	autoIndex: false,
});
try {
	const r = await restoreBrokenWeapons({ write });
	say(`deleted by a break: ${r.found}`);
	say(`restored before this run: ${r.already}`);
	for (const reason of LEFT_OUT) {
		say(`cannot come back, ${reason}: ${r.leftOut[reason]}`);
	}
	say(`to restore: ${r.toRestore}, of ${r.players} players`);
	for (const { error, serial } of r.failed) {
		say(`failed, item #${serial}: ${error}`);
	}
	say(write ? `restored: ${r.restored}` : "nothing written");
	if (r.failed.length > 0) {
		process.exitCode = 1;
	}
} finally {
	await mongoose.disconnect();
}
