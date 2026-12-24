// Account moves (#246): a root admin gives a player's account to another Steam
// account of theirs. The player's documents never change hands: the two user
// accounts swap their Steam identity in one transaction, and the row here is
// written in it. From then on the move has happened, once. What is left
// (rewriting the old SteamID64 on the player's rows) is a sweep that can stop
// and go on at any time: apps/server/src/services/admin/account-moves.
//
// status: switched = the player is on the new Steam account and the sweep
// still runs; done = nothing left; failed = the sweep gave up after its last
// try and staff were told ("Try again" on the player's page starts it again).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

export const ACCOUNT_MOVE_STATUSES = ["switched", "done", "failed"] as const;
export type AccountMoveStatus = (typeof ACCOUNT_MOVE_STATUSES)[number];

const accountMoveSchema = new Schema(
	{
		/** Sweep runs started since the move or the last "Try again". */
		attempts: { default: 0, type: Number },
		/** Rows left with the old SteamID64: the new one already had that row. */
		clashes: { default: {}, type: Mixed },
		createdAt: { default: Date.now, required: true, type: Date },
		finishedAt: { default: null, type: Date },
		/** Fields the sweep has finished ("collection:path"), so a rerun skips them. */
		finishedPaths: { default: [], type: [String] },
		/** SteamID64 the player had; now on the locked account. */
		fromSteamId: { required: true, type: String },
		/** Why the last sweep run stopped. */
		lastError: { default: null, type: String },
		/** One sweep at a time, and not before this moment. */
		leaseUntil: { default: null, type: Date },
		/** What the staff member wrote. */
		reason: { required: true, type: String },
		/** Linked accounts the move removed, until their roles are cleaned up. */
		removedLinks: { default: null, type: Mixed },
		/** The other ways to sign in were removed: the old account was stolen. */
		removedSignIns: { default: false, type: Boolean },
		/** Rows given the new SteamID64, per collection. */
		rewritten: { default: {}, type: Mixed },
		/** The locked account: it was the new Steam account's own, empty one. */
		shellUserId: { ref: "User", required: true, type: ObjectId },
		startedById: { ref: "User", required: true, type: ObjectId },
		status: {
			default: "switched",
			enum: ACCOUNT_MOVE_STATUSES,
			required: true,
			type: String,
		},
		/** SteamID64 the player has now. */
		toSteamId: { required: true, type: String },
		/** The player: the same user id before and after. */
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "account_moves", versionKey: false }
);
// A Steam account is left once and reached once: two moves racing over the
// same Steam account cannot both commit.
accountMoveSchema.index({ fromSteamId: 1 }, { unique: true });
accountMoveSchema.index({ toSteamId: 1 }, { unique: true });
// The staff page of the player and of the locked account.
accountMoveSchema.index({ userId: 1, createdAt: -1 });
accountMoveSchema.index({ shellUserId: 1 });
// The sweep job: moves with work left.
accountMoveSchema.index({ status: 1, leaseUntil: 1 });

export const AccountMoveModel = defineModel("AccountMove", accountMoveSchema);
export type AccountMove = InferSchemaType<typeof accountMoveSchema>;
