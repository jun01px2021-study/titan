/**
 * SourceBans restore (#600): puts the 94 SourceBans bans back in force that
 * one unsigned write lifted on 14 Dec 2026 04:27:46 UTC, from the copy in
 * `legacy_bans_bans` (services/admin/sourcebans-restore.ts).
 *   bun run --cwd apps/server bans:restore-sourcebans            dry run: counts only
 *   bun run --cwd apps/server bans:restore-sourcebans --write    restores them
 * In the server image: env-from-files bun dist/restore-sourcebans-bans.mjs [--write]
 * Prints no names or SteamIDs; bans left out are listed by their ban id. It
 * refuses to write when the copy does not hold exactly the 94 bans or a ban
 * does not match. Rows are saved to `data_migration_backups` first, and a
 * second run only does what is left.
 *
 * With the Discord ban sync on (#1361), its next runs also ban the restored
 * players who linked Discord in the community Discord.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	type Reach,
	restoreSourceBans,
} from "../services/admin/sourcebans-restore";
import {
	countResult,
	EXCLUSIONS,
	PROBLEMS,
} from "../services/admin/sourcebans-restore-plan";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;
const say = (line: string) => console.log(`restore-sourcebans-bans: ${line}`);
const reachLine = (r: Reach) =>
	`${r.players} players, ${r.discord} with a linked Discord account, ${r.signedIn} signed in since the lift`;

say(
	`target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-restore-sourcebans-bans",
	autoCreate: false,
	autoIndex: false,
});
try {
	const s = await restoreSourceBans({ write });
	const permanent = s.rows.filter((r) => r.copy.permanent).length;
	say(
		`in force in the copy: ${s.rows.length} (${permanent} permanent, ${s.rows.length - permanent} timed)`
	);
	say(
		`to restore: ${countResult(s.rows, "restore")}, restored before: ${countResult(s.rows, "restored")}`
	);
	for (const reason of [...EXCLUSIONS, ...PROBLEMS]) {
		const ids = s.rows
			.filter((r) => r.result === reason)
			.map((r) => r.ban?.id ?? `SourceBans ${r.copy.sbppId}`);
		if (ids.length > 0) {
			say(`left out, ${reason}: ${ids.length} (${ids.join(", ")})`);
		}
	}
	say(`all in the copy: ${reachLine(s.reach.plan)}`);
	say(`to restore: ${reachLine(s.reach.restore)}`);
	say(
		`differ from the copy now: reason ${s.differs.reason}, start ${s.differs.start}, expiry ${s.differs.expiry}, moderator ${s.differs.moderator}`
	);
	say(
		`bans still lifted by that write, SourceBans or not: ${s.liftedInWindow} (before this run)`
	);
	say(
		`appeal tickets since the lift, check by hand: ${s.appealTickets.length}${s.appealTickets.length > 0 ? ` (${s.appealTickets.map((n) => `#${n}`).join(", ")})` : ""}`
	);
	for (const reason of s.refused) {
		say(`refused: ${reason}`);
	}
	if (s.refused.length > 0) {
		process.exitCode = 1;
	} else if (write) {
		say(
			`done: restored ${s.restored}, changed meanwhile ${s.changedMeanwhile}`
		);
	}
} finally {
	await mongoose.disconnect();
}
