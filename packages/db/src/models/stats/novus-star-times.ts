// NovusStarTimes: new (#1483). What the star times of a mission are worked out
// from, per team size and x1000 setting: the robots of the loaded mission file
// (`load`, sent by the game servers) and the star times its recorded ranked
// clears ask for (NovusMissionCompletion, `times`). The rules are mvmStarPlan
// in @hype/game-contract.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";
import { ordered } from "./mvm-schemas";

/** MvmLoad of @hype/game-contract, checked there. */
const loadSchema = new Schema(
	{
		healthPercent: { required: true, type: Number },
		keepPercent: { required: true, type: Number },
		tankPercent: { required: true, type: Number },
		waves: { required: true, type: [Schema.Types.Mixed] },
	},
	{ _id: false }
);

const novusStarTimesSchema = new Schema(
	{
		/** Ranked clears `times` were worked out from. */
		clears: { default: 0, type: Number },
		/** UTC day ("2026-01-31") of the last change of `times`: one step a day. */
		day: { default: "", type: String },
		load: { type: loadSchema },
		map: { required: true, type: String },
		popfile: { default: "", type: String },
		teamSize: { required: true, type: Number },
		/** The clears' slowest seconds for 5, 4, 3 and 2 stars, in that order; empty without clears. */
		times: { default: [], type: [Number] },
		x1000: { default: false, type: Boolean },
	},
	{ collection: "novus_star_times", versionKey: false }
);
novusStarTimesSchema.index(
	ordered(["map", 1], ["popfile", 1], ["teamSize", 1], ["x1000", 1]),
	{ unique: true }
);

export const NovusStarTimesModel = defineModel(
	"NovusStarTimes",
	novusStarTimesSchema
);
export type NovusStarTimes = InferSchemaType<typeof novusStarTimesSchema>;
