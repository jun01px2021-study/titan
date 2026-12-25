// One-time data step (titantf/titan#2000): Christmas Wonderland is back. Its
// five challenges get a rule that counts (./christmas-wonderland-data.ts).
// Goals, rewards and the players' rows stay, so nobody is paid twice.
//
// To undo: the marker in `data_migrations` has the old rule and text of every
// row it changed.
import { mongoose } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { isStepOnHold } from "../game/challenges-contracts/game-fit";
import {
	CHRISTMAS_SET,
	CHRISTMAS_SET_WORDS,
	CHRISTMAS_STEP_WORDS,
	CHRISTMAS_STEPS,
} from "./christmas-wonderland-data";

type Id = mongoose.Types.ObjectId;

export const CHRISTMAS_MIGRATION_ID = "christmas-wonderland-2000";
/** The mode their rule named before the hold: a database #1747 did not reach. */
const OLD_MODE = "christmas wonderland";

interface Row {
	_id: Id;
	description?: string | null;
	filter?: { gamemodes?: { any?: string[] } } | null;
}

type Before = Pick<Row, "description" | "filter"> & { id: string };

export interface ChristmasBack {
	/** Rows with their old rule and text. */
	before: Before[];
	/** Not in this database, or changed since: these stay as they are. */
	left: string[];
}

interface Marker extends ChristmasBack {
	_id: string;
	at: Date;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");
const rowsOf = (name: "challenges" | "challenge_sets") =>
	mongoose.connection.collection<Row>(name);

const counted = ({ filter }: Row): boolean =>
	!(isStepOnHold(filter) || filter?.gamemodes?.any?.includes(OLD_MODE));

async function runOnce(
	now: Date,
	session: mongoose.ClientSession
): Promise<ChristmasBack | null> {
	const ran = await markers().findOne(
		{ _id: CHRISTMAS_MIGRATION_ID },
		{ session }
	);
	if (ran) {
		return null;
	}
	const result: ChristmasBack = { before: [], left: [] };
	for (const [id, filter] of Object.entries(CHRISTMAS_STEPS)) {
		const _id = new mongoose.Types.ObjectId(id);
		// biome-ignore lint/performance/noAwaitInLoops: one transaction runs one query at a time
		const row = await rowsOf("challenges").findOne({ _id }, { session });
		if (!row || counted(row)) {
			result.left.push(id);
			continue;
		}
		await rowsOf("challenges").updateOne(
			{ _id },
			{
				$set: { description: CHRISTMAS_STEP_WORDS, filter, updatedAt: now },
			},
			{ session }
		);
		result.before.push({
			description: row.description,
			filter: row.filter,
			id,
		});
	}
	// The set's text named the winter of 2019.
	if (result.before.length > 0) {
		const _id = new mongoose.Types.ObjectId(CHRISTMAS_SET);
		const set = await rowsOf("challenge_sets").findOneAndUpdate(
			{ _id },
			{ $set: { description: CHRISTMAS_SET_WORDS, updatedAt: now } },
			{ session }
		);
		if (set) {
			result.before.push({ description: set.description, id: CHRISTMAS_SET });
		}
	}
	await markers().insertOne(
		{ _id: CHRISTMAS_MIGRATION_ID, at: now, ...result },
		{ session }
	);
	return result;
}

/** Runs the step once; null when the marker says it already ran. */
export async function bringChristmasBackOnce(
	now = new Date()
): Promise<ChristmasBack | null> {
	try {
		return await withTransaction((session) => runOnce(now, session));
	} catch (error) {
		// Another replica wrote the marker first.
		if (isDuplicateKeyError(error)) {
			return null;
		}
		throw error;
	}
}
