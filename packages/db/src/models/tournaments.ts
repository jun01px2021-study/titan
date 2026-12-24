// Battle of Titan.TF (#108): the tournaments staff set up, and the players in
// them with their result per round. The task of a round is a normal challenge
// (./challenges.ts, `tournamentId`), so its progress is what the game servers
// already count.
import {
	TOURNAMENT_PLAYER_STATUSES,
	TOURNAMENT_STATUSES,
} from "@hype/contracts/tournaments";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

const roundSchema = new Schema(
	{
		/** How many went on, set with `cutAt`. */
		advanced: { default: null, type: Number },
		/**
		 * The task as the game counts it (services/player-contracts/law.ts),
		 * built when staff save it, so opening a round cannot fail on it.
		 */
		built: { required: true, type: Mixed },
		/** The challenge and its set, made when the round opens. */
		challengeId: { default: null, ref: "Challenge", type: ObjectId },
		challengeSetId: { default: null, ref: "ChallengeSet", type: ObjectId },
		/** Players who may not go on were taken out, before anyone is counted. */
		checkedAt: { default: null, type: Date },
		/** The round was counted and its players told. */
		cutAt: { default: null, type: Date },
		endsAt: { required: true, type: Date },
		/** How many the round was counted for, set with `cutAt`. */
		entered: { default: null, type: Number },
		/** The most that go on. 0: everyone who finishes. */
		keep: { min: 0, required: true, type: Number },
		name: { required: true, trim: true, type: String },
		openedAt: { default: null, type: Date },
		startsAt: { required: true, type: Date },
		/** The task as the staff form sends it. */
		task: { required: true, type: Mixed },
	},
	{ _id: false, minimize: false }
);

const tournamentSchema = new Schema(
	{
		cancelledAt: { default: null, type: Date },
		createdById: { ref: "User", required: true, type: ObjectId },
		description: { default: "", type: String },
		endedAt: { default: null, type: Date },
		name: { required: true, trim: true, type: String },
		/** Goes up with every staff change of the calendar, one at a time. */
		revision: { default: 0, type: Number },
		/** Rewards per place, from the items staff may give. */
		rewards: [
			{
				_id: false,
				fromPlace: { required: true, type: Number },
				items: [
					{
						_id: false,
						itemId: { ref: "StoreItem", required: true, type: ObjectId },
						quantity: { min: 1, required: true, type: Number },
					},
				],
				toPlace: { required: true, type: Number },
			},
		],
		/** Every placed player was paid or left out, and the result was posted. */
		rewardsPaidAt: { default: null, type: Date },
		rounds: [roundSchema],
		status: { default: "draft", enum: TOURNAMENT_STATUSES, type: String },
		winnerId: { default: null, ref: "User", type: ObjectId },
	},
	{ collection: "tournaments", minimize: false, timestamps: true }
);
tournamentSchema.index({ status: 1, endedAt: -1 });
tournamentSchema.index({ createdAt: -1, _id: -1 });

const tournamentPlayerSchema = new Schema(
	{
		enteredAt: { required: true, type: Date },
		/** When the rewards of the place were given. */
		paidAt: { default: null, type: Date },
		/** The final place. null: still playing, removed, or never scored. */
		place: { default: null, type: Number },
		/** One line per round that was counted for the player. */
		results: [
			{
				_id: false,
				completedAt: { default: null, type: Date },
				progress: { required: true, type: Number },
				/** The place in that round. */
				rank: { required: true, type: Number },
				round: { required: true, type: Number },
			},
		],
		/** The round the player is in, or the last one they were in, from 0. */
		round: { default: 0, required: true, type: Number },
		/** Why the place was not paid. */
		skip: {
			default: null,
			enum: ["banned", "deleted", "excluded", null],
			type: String,
		},
		status: {
			default: "playing",
			enum: TOURNAMENT_PLAYER_STATUSES,
			type: String,
		},
		steamId: { required: true, type: String },
		tournamentId: { ref: "Tournament", required: true, type: ObjectId },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "tournament_players", timestamps: true }
);
tournamentPlayerSchema.index({ tournamentId: 1, userId: 1 }, { unique: true });
tournamentPlayerSchema.index({ tournamentId: 1, round: 1, status: 1 });
tournamentPlayerSchema.index({ tournamentId: 1, place: 1, _id: 1 });

export const TournamentModel = defineModel("Tournament", tournamentSchema);
export const TournamentPlayerModel = defineModel(
	"TournamentPlayer",
	tournamentPlayerSchema
);
export type Tournament = InferSchemaType<typeof tournamentSchema>;
export type TournamentPlayer = InferSchemaType<typeof tournamentPlayerSchema>;
