// The yearly birthday gift from titan.tf (#222): what it is (one row, edited by
// root on /admin/commerce) and who got it when. The gift itself is a Voucher
// with a `userId` (./commerce-vouchers).
import { VOUCHER_KINDS } from "@hype/contracts/voucher-discount";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const BIRTHDAY_VOUCHER_SETTINGS_KEY = "birthday_voucher";

const birthdayVoucherSettingsSchema = new Schema(
	{
		enabled: { required: true, type: Boolean },
		key: {
			default: BIRTHDAY_VOUCHER_SETTINGS_KEY,
			type: String,
			unique: true,
		},
		kind: { enum: VOUCHER_KINDS, required: true, type: String },
		updatedBy: { default: null, ref: "User", type: ObjectId },
		/** Days the voucher works. */
		validDays: { min: 1, required: true, type: Number },
		/** Percent, or cents. */
		value: { min: 1, required: true, type: Number },
	},
	{ collection: "birthday_voucher_settings", timestamps: true }
);

export const BirthdayVoucherSettingsModel = defineModel(
	"BirthdayVoucherSettings",
	birthdayVoucherSettingsSchema
);
export type BirthdayVoucherSettingsRow = InferSchemaType<
	typeof birthdayVoucherSettingsSchema
>;

/**
 * The last gift of one player. One row each, never deleted: it is what makes
 * the gift once a year, also for two runs at once or a changed birthday.
 */
const birthdayVoucherClaimSchema = new Schema(
	{
		givenAt: { required: true, type: Date },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
		/** Calendar year of that birthday in the player's time zone. */
		year: { required: true, type: Number },
	},
	{ collection: "birthday_voucher_claims" }
);

export const BirthdayVoucherClaimModel = defineModel(
	"BirthdayVoucherClaim",
	birthdayVoucherClaimSchema
);
