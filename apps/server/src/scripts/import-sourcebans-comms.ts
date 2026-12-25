/**
 * Old SourceBans mutes and gags on the Ban Board (#433): copies them from the
 * archive in `legacy_bans_comms` to `sourcebans_comms`
 * (services/admin/sourcebans-comms.ts). History only: it mutes nobody and
 * touches no ban, Discord, notification, admin XP or strike.
 *   bun run --cwd apps/server bans:import-comms                  dry run: counts only
 *   bun run --cwd apps/server bans:import-comms --write          copies them
 *   bun run --cwd apps/server bans:import-comms --undo           dry run of the undo
 *   bun run --cwd apps/server bans:import-comms --undo --write   takes them off again
 * In the server image: env-from-files bun dist/import-sourcebans-comms.mjs [--undo] [--write]
 * Prints no names, SteamIDs or reasons. Safe to run again: it writes only rows
 * that are new or changed. The archive itself is never changed.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	COMM_PROBLEMS,
	importSourceBansComms,
	undoSourceBansComms,
} from "../services/admin/sourcebans-comms";

const { values } = parseArgs({
	options: { undo: { type: "boolean" }, write: { type: "boolean" } },
});
const write = values.write === true;
const say = (line: string) => console.log(`import-sourcebans-comms: ${line}`);

say(`target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`);
await createDb(ENV, {
	appName: "hype-import-sourcebans-comms",
	autoCreate: false,
	autoIndex: false,
});
try {
	if (values.undo) {
		const count = await undoSourceBansComms({ write });
		say(
			write
				? `done: took ${count} old mutes and gags off the Ban Board`
				: `to take off the Ban Board: ${count} old mutes and gags`
		);
	} else {
		const s = await importSourceBansComms({ write });
		const count = (type: string) =>
			s.rows.filter((r) => r.type === type).length;
		say(`in the archive: ${s.source}`);
		say(
			`for the Ban Board: ${s.rows.length} (${count("mute")} mutes, ${count("gag")} gags; ${s.rows.filter((r) => r.revokedAt).length} lifted by staff, ${s.rows.filter((r) => r.permanent).length} permanent)`
		);
		say(
			`left out: ${COMM_PROBLEMS.map((p) => `${p} ${s.leftOut[p]}`).join(", ")}`
		);
		say(`new ${s.new}, changed ${s.changed}, unchanged ${s.unchanged}`);
		if (s.source === 0) {
			say("refused: the archive has no mutes or gags");
			process.exitCode = 1;
		} else if (write) {
			say(`done: wrote ${s.written}`);
			say("to undo: the same command with --undo --write");
		}
	}
} finally {
	await mongoose.disconnect();
}
