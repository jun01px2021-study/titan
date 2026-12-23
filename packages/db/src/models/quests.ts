// Quests: the quest list, what each player holds, and reports filed in-game.
//
// Legacy tables: quest, quest_inventory, quest_report. Their migration map is
// `progressionLegacyTableMap` in progression.ts.
import { type InferSchemaType, Schema } from "mongoose";

import { legacyField, legacyPlugin } from "../lib/legacy";
import { defineModel } from "../lib/model";

const { ObjectId, Mixed } = Schema.Types;

/** `quest_reward` value that marks a quest as HARD in the UI. */
export const HARD_QUEST_REWARD = 10;

/* -------------------------------------------------------------------------- */
/* quest → Quest                                                              */
/* -------------------------------------------------------------------------- */
const questSchema = new Schema(
	{
		...legacyField, // quest_id
		description: { default: "", type: String }, // quest_description (plain text)
		enabled: { default: true, type: Boolean }, // quest_enabled (in the drop pool)
		/** Game API: normalised LawFilter (@hype/game-contract `LawFilterSchema`), backfilled from legacy params. */
		filter: { type: Mixed },
		points: { default: 0, min: 0, type: Number }, // quest_points (goal)
		reward: { default: 0, type: Number }, // quest_reward (10 = HARD)
	},
	{ collection: "quests", timestamps: true }
);
questSchema.plugin(legacyPlugin);
questSchema.index({ enabled: 1, description: 1 });

export const QuestModel = defineModel("Quest", questSchema);
export type Quest = InferSchemaType<typeof questSchema>;

/* -------------------------------------------------------------------------- */
/* quest_inventory → PlayerQuest (synced from game servers)                    */
/* -------------------------------------------------------------------------- */
const playerQuestSchema = new Schema(
	{
		...legacyField, // (no PK in legacy; left empty)
		/** Game API: completion time (set once, by the quest handler). */
		completedAt: { type: Date },
		/** Game API: pinned on the player's HUD. */
		pinned: { default: false, type: Boolean },
		progress: { default: 0, min: 0, type: Number }, // quest_progress
		questId: { ref: "Quest", required: true, type: ObjectId }, // quest_id
		/** Game API: when the quest dropped for the player. */
		receivedAt: { type: Date },
		/** 0 = active (legacy tinyint; other values = completed/abandoned by the game plugin). */
		status: { default: 0, type: Number }, // quest_status
		steamId: { required: true, type: String }, // steamid (Steam3 → SteamID64)
		userId: { ref: "User", type: ObjectId }, // resolved from steamid (unset for players who never signed in)
	},
	{ collection: "quest_inventory", timestamps: true }
);
playerQuestSchema.plugin(legacyPlugin);
playerQuestSchema.index({ userId: 1, status: 1 });
playerQuestSchema.index({ steamId: 1, status: 1 });
playerQuestSchema.index({ questId: 1 });

export const PlayerQuestModel = defineModel("PlayerQuest", playerQuestSchema);
export type PlayerQuest = InferSchemaType<typeof playerQuestSchema>;

/* -------------------------------------------------------------------------- */
/* quest_report → QuestReport (filed in-game)                                 */
/* -------------------------------------------------------------------------- */
const questReportSchema = new Schema(
	{
		...legacyField, // id
		createdAt: { default: Date.now, type: Date }, // time (unix ts)
		description: { default: "", type: String }, // description (plain text, rendered escaped)
		questId: { ref: "Quest", required: true, type: ObjectId }, // quest_id
		steamId: { default: "", type: String }, // steamid (reporter, SteamID64)
		userId: { ref: "User", type: ObjectId }, // reporter (resolved from steamid)
	},
	{ collection: "quest_reports", versionKey: false }
);
questReportSchema.plugin(legacyPlugin);
questReportSchema.index({ questId: 1, createdAt: -1 });

export const QuestReportModel = defineModel("QuestReport", questReportSchema);
export type QuestReport = InferSchemaType<typeof questReportSchema>;
