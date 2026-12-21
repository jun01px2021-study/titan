// GET /api/servers/commands follows the plugins (titantf/titan#103). docs-gen
// (scripts/game/commands-site.ts) writes commands.generated.json from every
// RegConsoleCmd and RegAdminCmd of the listed plugins; docs-gen's drift check
// in CI keeps it current with each commit. The job `server-command-sync` runs
// this at each API start (so each deploy) and daily: new commands are added,
// changed ones updated and removed ones deleted. The admin commands manager
// can still fix a row by hand; the next deploy puts the plugins' text back.
import { ServerCommandModel } from "@hype/db";
import type { Types } from "mongoose";

import generated from "./commands.generated.json";

export interface GeneratedCommand {
	alias: string;
	category: string;
	command: string;
	description: string;
}

export interface CommandSyncResult {
	added: number;
	removed: number;
	total: number;
	updated: number;
}

type Write = Parameters<typeof ServerCommandModel.bulkWrite>[0][number];
type StoredCommand = { [K in keyof GeneratedCommand]?: string | null } & {
	_id: Types.ObjectId;
};

const keyOf = (command: string) => command.toLowerCase();

const FIELDS = ["alias", "category", "command", "description"] as const;

/** The writes that turn the stored rows into `want` (exported for tests). */
export function commandSyncWrites(
	have: readonly StoredCommand[],
	want: readonly GeneratedCommand[]
): { result: CommandSyncResult; writes: Write[] } {
	const wanted = new Map(want.map((c) => [keyOf(c.command), c]));
	const kept = new Set<string>();
	const writes: Write[] = [];
	let removed = 0;
	let updated = 0;
	for (const row of have) {
		const key = keyOf(row.command ?? "");
		const next = wanted.get(key);
		if (!next || kept.has(key)) {
			writes.push({ deleteOne: { filter: { _id: row._id } } });
			removed += 1;
			continue;
		}
		kept.add(key);
		if (FIELDS.some((f) => (row[f] ?? "") !== next[f])) {
			writes.push({
				updateOne: { filter: { _id: row._id }, update: { $set: next } },
			});
			updated += 1;
		}
	}
	const fresh = want.filter((c) => !kept.has(keyOf(c.command)));
	for (const document of fresh) {
		writes.push({ insertOne: { document } });
	}
	return {
		result: { added: fresh.length, removed, total: want.length, updated },
		writes,
	};
}

/** Make the stored command list match the plugins. A no-op when it already does. */
export async function syncServerCommands(): Promise<CommandSyncResult> {
	const have = await ServerCommandModel.find({})
		.select("alias category command description")
		.lean();
	const { result, writes } = commandSyncWrites(have, generated);
	if (writes.length > 0) {
		await ServerCommandModel.bulkWrite(writes, { ordered: false });
	}
	return result;
}
