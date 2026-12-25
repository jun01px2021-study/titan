/**
 * One-off (#2012): everyone with a pet picked in !pets gets that pet as an item
 * (services/inventory/pets/adopted.ts).
 *   bun run --cwd apps/server pets:move-adopted            dry run: counts only
 *   bun run --cwd apps/server pets:move-adopted --write    keeps the choices, then gives the pets
 * In the server image: env-from-files bun dist/move-adopted-pets.mjs [--write]
 * Safe to run again: a player who has the pet never gets a second one. The
 * first full run also starts the job that moves choices that arrive later.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	countAdoptedPets,
	markAdoptedPetsMoved,
	moveAdoptedPets,
} from "../services/inventory/pets/adopted";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

async function printCounts(when: string): Promise<boolean> {
	const c = await countAdoptedPets();
	console.log(
		`  ${when}: ${c.players} players with an old pet, ${c.pets} pets given, ${c.waiting} waiting; not moved: ${c.staff} staff, ${c.unknown} unknown`
	);
	return c.match;
}

console.log(
	`move-adopted-pets: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, { appName: "hype-move-adopted-pets", autoIndex: false });
await printCounts("before");
if (write) {
	const r = await moveAdoptedPets();
	console.log(
		`  this run: ${r.backedUp} choices kept, ${r.given} pets given, ${r.worn} of them equipped, ${r.errors} errors`
	);
	const match = await printCounts("after");
	if (r.errors === 0) {
		await markAdoptedPetsMoved();
	}
	console.log(match ? "✓ the counts match" : "✗ the counts do not match");
	process.exitCode = match && r.errors === 0 ? 0 : 1;
} else {
	console.log("✓ nothing written");
}
await mongoose.disconnect();
