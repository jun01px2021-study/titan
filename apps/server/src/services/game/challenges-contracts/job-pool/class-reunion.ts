// One-time data step (#853): the guild contract "Class Reunion" asked for 60
// kills per class, and two pool jobs ask for the same 60 as Demoman and as
// Heavy. A guild goal must not repeat a job's, so it asks for 75 now
// (./guild-jobs.ts). ./seed.ts never writes a contract twice, so this raises
// the one already in the database. A goal staff changed stays as they left it,
// and runs players already took keep their own copies.
import { ContractModel, ContractTaskModel, mongoose } from "@hype/db";

import { type JobClass, kills } from "./seed-kit";

export const CLASS_REUNION_MIGRATION_ID = "guild-class-reunion-853";

const NAME = "Class Reunion";
const BEFORE = 60;
const AFTER = 75;
const CLASSES: readonly JobClass[] = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
];

interface Marker {
	_id: string;
	at: Date;
	changed: number;
}

/** Runs the step once; the goals it raised, or null when it already ran. */
export async function raiseClassReunionOnce(): Promise<number | null> {
	const markers = mongoose.connection.collection<Marker>("data_migrations");
	if (await markers.findOne({ _id: CLASS_REUNION_MIGRATION_ID })) {
		return null;
	}
	const contract = await ContractModel.findOne(
		{ name: NAME, origin: "guild" },
		{ _id: 1 }
	).lean();
	let changed = 0;
	if (contract) {
		const results = await Promise.all(
			CLASSES.map((cls) =>
				ContractTaskModel.updateOne(
					{
						contractId: contract._id,
						description: kills(BEFORE, cls).description,
						goal: BEFORE,
						runId: null,
					},
					{ $set: { description: kills(AFTER, cls).description, goal: AFTER } }
				)
			)
		);
		changed = results.reduce((sum, r) => sum + r.modifiedCount, 0);
	}
	await markers.updateOne(
		{ _id: CLASS_REUNION_MIGRATION_ID },
		{ $setOnInsert: { at: new Date(), changed } },
		{ upsert: true }
	);
	return changed;
}
