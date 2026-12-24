// The settings of the weapons with random stats (#1838): one row that holds
// only what staff changed. The contract schema checks it on every read
// (@hype/contracts/random-weapons); what is missing reads as the defaults.
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed } = Schema.Types;

/** The one settings row (`key`). */
export const RANDOM_WEAPON_SETTINGS_KEY = "random-weapons";

const randomWeaponSettingsSchema = new Schema(
	{
		key: { required: true, type: String, unique: true },
		settings: { default: {}, type: Mixed },
	},
	{ collection: "random_weapon_settings", minimize: false, timestamps: true }
);
export const RandomWeaponSettingsModel = defineModel(
	"RandomWeaponSettings",
	randomWeaponSettingsSchema
);
