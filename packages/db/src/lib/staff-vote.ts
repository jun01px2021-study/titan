// The fields every staff vote has (bans: ../models/ban-reviews.ts, the
// Workshop: ../models/workshop-reviews.ts). The voters and the votes needed
// are fixed when the vote opens, so later settings or staff changes never move
// a running vote. Each model adds its own subject, votes and outcome.
import { STAFF_VOTE_STATUSES } from "@hype/contracts/staff-votes";
import { Schema } from "mongoose";

const { ObjectId } = Schema.Types;

/** Kept as the literal `true`, so the models know the field is always set. */
const required = true as const;

export const staffVoteFields = {
	/** Root's or the system's note on how it ended. */
	closingNote: { default: null, maxlength: 1000, type: String },
	decidedAt: { default: null, type: Date },
	/** Root (override) or the voter whose vote settled it; null for the system. */
	decidedById: { default: null, ref: "User", type: ObjectId },
	/** Past this, root is told the vote has stalled. */
	dueAt: { required, type: Date },
	/** Staff who may vote (all staff but the people it is about). */
	eligibleIds: { default: [], type: [ObjectId] },
	escalatedAt: { default: null, type: Date },
	openedAt: { required, type: Date },
	override: { default: false, type: Boolean },
	remindedAt: { default: null, type: Date },
	/** Votes one side needs, fixed at open. */
	required: { min: 0, required, type: Number },
	status: {
		default: "open",
		enum: STAFF_VOTE_STATUSES,
		required,
		type: String,
	},
};

/** The fields of one vote, next to the `choice` each model names itself. */
export const castVoteFields = {
	createdAt: { default: Date.now, type: Date },
	reason: { maxlength: 1000, required, type: String },
	voterId: { ref: "User", required, type: ObjectId },
};

/** The settings root edits for a kind of vote. */
export const staffVoteRuleFields = {
	minimum: { min: 1, required, type: Number },
	percent: { max: 100, min: 1, required, type: Number },
	updatedBy: { default: null, ref: "User", type: ObjectId },
};
