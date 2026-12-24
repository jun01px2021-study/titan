// Work package: commerce. Shop vouchers (#202): a discount on one cart, as a
// code or as an inventory item. Shapes: @hype/contracts/vouchers. What it takes
// off: @hype/contracts/voucher-discount. Money is integer cents.
import { VOUCHER_KINDS } from "@hype/contracts/voucher-discount";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* Voucher: made and ended by staff, never deleted or changed. One with a      */
/* `userId` is a gift from titan.tf to that player (./birthday-voucher).       */
/* -------------------------------------------------------------------------- */
const voucherSchema = new Schema(
	{
		/** The code as staff typed it; empty when the voucher is an item. */
		code: { default: "", type: String },
		/** `code` in lower case: players may type it in any letter case. */
		codeKey: { default: "", type: String },
		/** Set when staff ended it. It does not come back. */
		endedAt: { default: null, type: Date },
		expiresAt: { required: true, type: Date },
		/** Cents it took off in all. */
		givenCents: { default: 0, min: 0, type: Number },
		/** The item that is the voucher; each copy works for one purchase. */
		itemId: { default: null, ref: "StoreItem", type: ObjectId },
		/** The items it counts for; empty is every item of the shop. */
		itemIds: [{ ref: "StoreItem", type: ObjectId }],
		kind: { enum: VOUCHER_KINDS, required: true, type: String },
		name: { required: true, type: String },
		/** Purchases it was used for. */
		used: { default: 0, min: 0, type: Number },
		/** The only player who can use it. Has no code and is no item. */
		userId: { default: null, index: true, ref: "User", type: ObjectId },
		/** Purchases a code can be used for; 0 is no limit. */
		uses: { default: 0, min: 0, type: Number },
		/** Percent, or cents. */
		value: { min: 1, required: true, type: Number },
	},
	{ collection: "vouchers", timestamps: true }
);
// A code belongs to one voucher for good: an ended code never means a new one.
voucherSchema.index(
	{ codeKey: 1 },
	{ partialFilterExpression: { codeKey: { $gt: "" } }, unique: true }
);
// An item is one voucher at a time; a new one can follow an ended one.
voucherSchema.index(
	{ itemId: 1 },
	{
		partialFilterExpression: {
			endedAt: { $type: "null" },
			itemId: { $type: "objectId" },
		},
		unique: true,
	}
);

export const VoucherModel = defineModel("Voucher", voucherSchema);
export type Voucher = InferSchemaType<typeof voucherSchema>;

/* -------------------------------------------------------------------------- */
/* VoucherUse: one purchase paid with a voucher. Written in its transaction.   */
/* -------------------------------------------------------------------------- */
const voucherUseSchema = new Schema(
	{
		/** Paid with the code; a player uses a code once. */
		byCode: { required: true, type: Boolean },
		discountCents: { min: 1, required: true, type: Number },
		purchaseId: {
			ref: "ShopPurchase",
			required: true,
			type: ObjectId,
			unique: true,
		},
		userId: { index: true, ref: "User", required: true, type: ObjectId },
		voucherId: { ref: "Voucher", required: true, type: ObjectId },
	},
	{ collection: "voucher_uses", timestamps: true }
);
voucherUseSchema.index(
	{ voucherId: 1, userId: 1 },
	{ partialFilterExpression: { byCode: true }, unique: true }
);

export const VoucherUseModel = defineModel("VoucherUse", voucherUseSchema);
export type VoucherUse = InferSchemaType<typeof voucherUseSchema>;

/* -------------------------------------------------------------------------- */
/* CartVoucher: the voucher in a player's cart. One each, so never two.        */
/* -------------------------------------------------------------------------- */
const cartVoucherSchema = new Schema(
	{
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
		voucherId: { ref: "Voucher", required: true, type: ObjectId },
	},
	{ collection: "cart_vouchers", timestamps: true }
);

export const CartVoucherModel = defineModel("CartVoucher", cartVoucherSchema);
export type CartVoucher = InferSchemaType<typeof cartVoucherSchema>;
