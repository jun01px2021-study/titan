// Work package: commerce. Who may withdraw metal (titantf/titan#1695).
//
// - WithdrawalSettings: the one settings row staff edit in the admin panel.
//   Defaults live in `@hype/contracts/withdrawal-limits`.
// - SteamBanCheck: the last answer Steam gave about one account's bans, so
//   one player's page views do not ask Steam again and again.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/** The one settings row (`key`). */
export const WITHDRAWAL_SETTINGS_KEY = "withdrawals";

const withdrawalSettingsSchema = new Schema(
	{
		dailyMax: { min: 0, required: true, type: Number },
		dailyPerLevel: { min: 0, required: true, type: Number },
		dailyPerReputation: { min: 0, type: Number },
		dailyRefined: { min: 0, required: true, type: Number },
		key: { default: WITHDRAWAL_SETTINGS_KEY, type: String, unique: true },
		minAccountDays: { min: 0, required: true, type: Number },
		minLevel: { min: 0, required: true, type: Number },
		minPlayHours: { min: 0, required: true, type: Number },
		minReputation: { type: Number },
		updatedBy: { default: null, ref: "User", type: ObjectId },
	},
	{ collection: "withdrawal_settings", timestamps: true }
);

export const WithdrawalSettingsModel = defineModel(
	"WithdrawalSettings",
	withdrawalSettingsSchema
);
export type WithdrawalSettingsRow = InferSchemaType<
	typeof withdrawalSettingsSchema
>;

const steamBanCheckSchema = new Schema(
	{
		/** Barred from trading or from the Steam community. */
		banned: { required: true, type: Boolean },
		checkedAt: { required: true, type: Date },
		steamId: { required: true, type: String, unique: true },
	},
	{ collection: "steam_ban_checks", versionKey: false }
);

export const SteamBanCheckModel = defineModel(
	"SteamBanCheck",
	steamBanCheckSchema
);
export type SteamBanCheck = InferSchemaType<typeof steamBanCheckSchema>;
