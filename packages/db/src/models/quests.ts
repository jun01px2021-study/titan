// Quests: the quest list, what each player holds, and reports filed in-game.
//
// Legacy tables: quest, quest_inventory, quest_report. Their migration map is
// `progressionLegacyTableMap` in progression.ts.
import { DAILY_RARITIES } from "@hype/contracts/daily-contract-rules";
import { type InferSchemaType, Schema } from "mongoose";

import { legacyField, legacyPlugin } from "../lib/legacy";
import { defineModel } from "../lib/model";

const { ObjectId, Mixed } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* quest → Quest                                                              */
/* -------------------------------------------------------------------------- */
const questSchema = new Schema(
	{
		...legacyField, // quest_id
		description: { default: "", type: String }, // quest_description (plain text)
		/** How likely it drops next to the others: 1 is as likely as a normal one. */
		dropWeight: { default: 1, min: 0.01, type: Number },
		/** Changed by staff on the website: the legacy import leaves it alone (#1699). */
		editedAt: { type: Date },
		enabled: { default: true, type: Boolean }, // quest_enabled (in the drop pool)
		/** Drops until this moment; held copies stay. Unset: no end. */
		endsAt: { type: Date },
		/** Game API: normalised LawFilter (@hype/game-contract `LawFilterSchema`), backfilled from legacy params. */
		filter: { type: Mixed },
		/** A reward of its own `{ xp, gems, battlepassXp }`. Null: the usual one of its difficulty. */
		pay: { type: Mixed },
		/** Only for Titan+ members (#370). */
		plusOnly: { default: false, type: Boolean },
		points: { default: 0, min: 0, type: Number }, // quest_points (goal)
		/**
		 * Its rarity (#193): it drops less often and pays more. Null: none, as on
		 * every row from before this field.
		 */
		rarity: { default: null, enum: [...DAILY_RARITIES, null], type: String },
		/** Removed by staff: never listed or dropped again, held copies stay. */
		removedAt: { type: Date },
		reward: { default: 0, type: Number }, // quest_reward (10 = HARD)
		/**
		 * Who fills it (#196): one player, or everyone on a server, in a team or
		 * in a party together. Rows from before this field are for one player.
		 */
		scope: {
			default: "player",
			enum: ["player", "server", "team", "party"],
			type: String,
		},
		/** Who pays its reward (#174). Only a sponsored quest has it. */
		sponsor: {
			type: new Schema(
				{
					/** Paid to each player who finishes it. */
					cents: { min: 1, required: true, type: Number },
					href: { required: true, type: String },
					name: { required: true, type: String },
					sponsoredId: {
						ref: "SponsoredQuest",
						required: true,
						type: ObjectId,
					},
				},
				{ _id: false }
			),
		},
		/** Drops from this moment. Unset: at once. */
		startsAt: { type: Date },
		/** What staff picked in the editor (`dailyTaskSchema`); `filter` is built from it. */
		task: { type: Mixed },
		/** Hours a player has to finish it, from when they get it (#349). Unset: no limit. */
		timeLimitHours: { min: 1, type: Number },
	},
	{ collection: "quests", timestamps: true }
);
questSchema.plugin(legacyPlugin);
questSchema.index({ enabled: 1, description: 1 });
questSchema.index({ scope: 1, enabled: 1 });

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
		/** Its time limit ends here (#349), set when the player got it. Unset: no limit. */
		expiresAt: { type: Date },
		/**
		 * The contract as the player got it (`HeldTerms`), written when staff
		 * changed the goal, the objective or the reward: it finishes with these
		 * (#1699). Unset: the contract did not change.
		 */
		held: { type: Mixed },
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
