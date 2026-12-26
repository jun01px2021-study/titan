// Whether new players get in, stay and come back (titantf/titan#2091): the
// totals of one UTC day, without anything about a player. Kept for good: the
// play time they are counted from is deleted after 40 days.
import { PLAYER_SEGMENTS } from "@hype/contracts/player-return";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const count = { default: 0, min: 0, type: Number };

/** The players and joins of one segment, server, map and launcher answer. */
const rowSchema = new Schema(
	{
		back1: count,
		back3: count,
		back7: count,
		/** Players, each once a day, at the place of their first join. */
		connected: count,
		gotIn: count,
		/** Joins with a recorded loading result, and those that ended before it. */
		joinsRecorded: count,
		joinsLeft: count,
		/** null: not recorded. */
		launcher: { default: null, type: Boolean },
		/** Seconds each recorded join took to load. */
		loads: { default: [], type: [Number] },
		map: { default: "", type: String },
		/** The server's modes when it was counted (services/game hop-modes). */
		modes: { default: [], type: [String] },
		played10: count,
		segment: { enum: PLAYER_SEGMENTS, required: true, type: String },
		/** The game server's id, "" when the join names none. */
		serverId: { default: "", type: String },
		serverName: { default: "", type: String },
	},
	{ _id: false }
);

/** Referrals by the day they were made; counted again while they can change. */
const referralsSchema = new Schema(
	{ closed: count, invited: count, paid: count, waiting: count },
	{ _id: false }
);

const playerReturnDaySchema = new Schema(
	{
		countedAt: { required: true, type: Date },
		/** The UTC day, `YYYY-MM-DD`. */
		day: { required: true, type: String },
		referrals: { default: () => ({}), type: referralsSchema },
		rows: { default: [], type: [rowSchema] },
	},
	{ collection: "player_return_days", versionKey: false }
);
playerReturnDaySchema.index({ day: 1 }, { unique: true });

export const PlayerReturnDayModel = defineModel(
	"PlayerReturnDay",
	playerReturnDaySchema
);
export type PlayerReturnDayDoc = InferSchemaType<typeof playerReturnDaySchema>;
