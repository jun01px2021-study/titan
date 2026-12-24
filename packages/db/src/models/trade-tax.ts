// Work package: market
//
// The tax on player trades (titantf/titan#147): one row, edited by an admin
// on /admin/commerce/trade-tax. No row yet: the default of @hype/contracts
// applies.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const TRADE_TAX_SETTINGS_KEY = "trade_tax";

const tradeTaxSettingsSchema = new Schema(
	{
		key: { default: TRADE_TAX_SETTINGS_KEY, type: String, unique: true },
		/** Whole percent of the credits and gems in a trade; 0 = off. */
		percent: { min: 0, required: true, type: Number },
		updatedBy: { default: null, ref: "User", type: ObjectId },
	},
	{ collection: "trade_tax_settings", timestamps: true }
);

export const TradeTaxSettingsModel = defineModel(
	"TradeTaxSettings",
	tradeTaxSettingsSchema
);
export type TradeTaxSettingsRow = InferSchemaType<
	typeof tradeTaxSettingsSchema
>;
