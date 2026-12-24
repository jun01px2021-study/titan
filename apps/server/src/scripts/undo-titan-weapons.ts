/**
 * The way back from convert-titan-weapons.ts (#1650,
 * services/inventory/titan-weapons-undo.ts). The file holds players' ids: keep
 * it on the server.
 *   bun apps/server/src/scripts/undo-titan-weapons.ts save <file>           before the change: what it touches, as it is now
 *   bun apps/server/src/scripts/undo-titan-weapons.ts check <file>          what differs from the file
 *   bun apps/server/src/scripts/undo-titan-weapons.ts undo <file>           dry run: what the undo would change
 *   bun apps/server/src/scripts/undo-titan-weapons.ts undo <file> --write   undoes the change
 */
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	compareTitanWeapons,
	type SavedTitanWeapon,
	saveTitanWeapons,
	undoTitanWeapons,
} from "../services/inventory/titan-weapons-undo";

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: { write: { type: "boolean" } },
});
const [mode, file] = positionals;
if (!(file && (mode === "save" || mode === "check" || mode === "undo"))) {
	console.error(
		"Usage: undo-titan-weapons.ts save|check|undo <file> [--write]"
	);
	process.exit(1);
}
const write = values.write === true;
const dry = mode === "undo" && !write ? " (dry run)" : "";

const readSaved = async () =>
	JSON.parse(await readFile(file, "utf8")) as SavedTitanWeapon[];

console.log(
	`undo-titan-weapons: ${mode}, target ${describeMongoUrl(ENV.DATABASE_URL)}${dry}`
);
await createDb(ENV, {
	appName: "hype-undo-titan-weapons",
	autoCreate: false,
	autoIndex: false,
});

try {
	if (mode === "save") {
		const saved = await saveTitanWeapons();
		// "wx": never over a file that is there.
		await writeFile(file, JSON.stringify(saved), { flag: "wx", mode: 0o600 });
		for (const { banked, def, held } of saved) {
			console.log(
				`  ${def.name}: ${held.length} in inventories, ${banked.length} in the bank`
			);
		}
	} else if (mode === "check") {
		const rows = await compareTitanWeapons(await readSaved());
		for (const row of rows) {
			const { banked, definition, held, name } = row;
			console.log(
				`  ${name}: definition ${definition ? "same" : "DIFFERENT"}, inventories ${held.same} of ${held.saved} same (${held.added} more now), bank ${banked.same} of ${banked.saved} same (${banked.added} more now)`
			);
		}
	} else {
		const rows = await undoTitanWeapons(await readSaved(), write);
		for (const row of rows) {
			console.log(
				`  ${row.name}: definition ${row.definition ? "put back" : "not changed, left alone"}, copies ${row.copies}, with the weapon since ${row.later}`
			);
		}
	}
} finally {
	await mongoose.disconnect();
}
