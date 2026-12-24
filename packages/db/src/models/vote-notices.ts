// Telling players about votes and polls (#262): one row per vote of the
// Voting Board or poll in a forum thread, written in the transaction that
// makes it and worked off by the `vote-notices` job (apps/server
// services/vote-notices). The row is deleted once the result was told, so a
// vote without one is never announced again.
import { type InferSchemaType, Schema, type Types } from "mongoose";

import { defineModel } from "../lib/model";

/** What can be voted on. Another place with votes adds its kind here. */
export const VOTE_NOTICE_KINDS = ["forum-poll", "vote"] as const;
export type VoteNoticeKind = (typeof VOTE_NOTICE_KINDS)[number];

/**
 * - new: just made, not announced yet
 * - telling: players are told that it opened, page by page
 * - open: waits for its end
 * - closing: who voted is told the result, page by page
 */
export const VOTE_NOTICE_PHASES = [
	"new",
	"telling",
	"open",
	"closing",
] as const;
export type VoteNoticePhase = (typeof VOTE_NOTICE_PHASES)[number];

const voteNoticeSchema = new Schema(
	{
		createdAt: { default: Date.now, immutable: true, type: Date },
		/** The last player of the pages told in this phase; null = none yet. */
		cursor: { default: null, type: Schema.Types.ObjectId },
		kind: { enum: VOTE_NOTICE_KINDS, required: true, type: String },
		phase: { default: "new", enum: VOTE_NOTICE_PHASES, type: String },
		/** The vote, or the poll, by kind. */
		subjectId: { required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "vote_notices", versionKey: false }
);
voteNoticeSchema.index({ kind: 1, subjectId: 1 }, { unique: true });

export const VoteNoticeModel = defineModel("VoteNotice", voteNoticeSchema);
export type VoteNotice = InferSchemaType<typeof voteNoticeSchema>;

/** One row, as `.lean<VoteNoticeRow[]>()` reads it. */
export interface VoteNoticeRow {
	_id: Types.ObjectId;
	createdAt: Date;
	cursor: Types.ObjectId | null;
	kind: VoteNoticeKind;
	phase: VoteNoticePhase;
	subjectId: Types.ObjectId;
}
