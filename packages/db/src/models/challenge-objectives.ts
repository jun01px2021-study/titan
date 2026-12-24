// Work package: challenges
//
// One objective of a Challenge that asks for several things (titantf/titan#248).
// Only a challenge with two or more has a list. One with a single module keeps
// it in its own `lawModuleId`, `parameters`, `map`, `filter` and `points`, so
// rows of before need no change.
import { Schema } from "mongoose";

const { ObjectId, Mixed } = Schema.Types;

export const challengeObjectiveSchema = new Schema(
	{
		/** Game API: normalised LawFilter. Unset: read from parameters/map. */
		filter: { type: Mixed },
		lawModuleId: { ref: "LawModule", required: true, type: ObjectId },
		/** Map filter for the LAW module (e.g. mvm_decoy). */
		map: { default: "", type: String },
		/** What to do, as the player reads it. */
		name: { required: true, trim: true, type: String },
		/** CSV module parameters, as on a challenge. */
		parameters: { default: "", type: String },
		/** Its own goal. */
		points: { min: 1, required: true, type: Number },
	},
	{ _id: false }
);
