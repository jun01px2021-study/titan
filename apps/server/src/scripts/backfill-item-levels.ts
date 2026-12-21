/**
 * Item level backfill (#851): copies granted before item levels get one roll
 * within their definition's level range, like a copy granted today
 * (services/inventory/level-backfill.ts). Inventory rows, open held rows and
 * active market listings. One summary line per run.
 *   bun run --cwd apps/server items:backfill-levels            dry run: counts only
 *   bun run --cwd apps/server items:backfill-levels --write    rolls the levels
 *   bun run --cwd apps/server items:backfill-levels --revert <backup.jsonl>
 * In the server image: env-from-files bun dist/backfill-item-levels.mjs [--write]
 * `--write` appends every level it sets to a JSON-lines backup first
 * (`--backup <file>`, default a new file in the temp dir, named in the
 * output); `--revert` unsets the levels in a backup that still hold the
 * backfilled value. Safe to rerun: copies that have a level are never read or
 * written, so a second run finds nothing. Done when a dry run reports
 * `missing` all zero.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	backfillItemLevels,
	type LevelFill,
	levelBackfillLine,
	revertItemLevels,
} from "../services/inventory/level-backfill";

const { values } = parseArgs({
	options: {
		backup: { type: "string" },
		revert: { type: "string" },
		write: { type: "boolean" },
	},
});
const { revert } = values;
const write = values.write === true;
const backup = write
	? (values.backup ??
		join(
			tmpdir(),
			`item-levels-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`
		))
	: undefined;
if (backup && existsSync(backup)) {
	console.error(
		`backfill-item-levels: ${backup} exists, pick a new backup file`
	);
	process.exit(1);
}
if (revert && write) {
	console.error("backfill-item-levels: --revert and --write do not mix");
	process.exit(1);
}

let mode = write ? "" : " (dry run)";
if (revert) {
	mode = ` (revert ${revert})`;
}
console.log(
	`backfill-item-levels: target ${describeMongoUrl(ENV.DATABASE_URL)}${mode}${backup ? `, backup ${backup}` : ""}`
);
// A dry run reads only: no index builds or collection creation on the target.
await createDb(ENV, {
	appName: "hype-backfill-item-levels",
	autoCreate: false,
	autoIndex: false,
});
try {
	if (revert) {
		const fills = readFileSync(revert, "utf8")
			.split("\n")
			.filter((line) => line.trim() !== "")
			.map((line) => JSON.parse(line) as LevelFill);
		const n = await revertItemLevels(fills);
		console.log(
			`item level revert: ${fills.length} backup rows; unset inventory ${n.inventory}, held ${n.held}, listed ${n.listed}`
		);
	} else {
		const report = await backfillItemLevels({
			onFill: (fills) => {
				if (backup) {
					appendFileSync(
						backup,
						fills.map((f) => `${JSON.stringify(f)}\n`).join("")
					);
				}
			},
			write,
		});
		console.log(levelBackfillLine(report));
	}
} finally {
	await mongoose.disconnect();
}
