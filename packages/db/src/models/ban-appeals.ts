// Ban appeals (#1629): their own records, no longer a support ticket.
//
// - BanAppeal: one appeal by a banned player, with the ban as it was when it
//   was sent, its status, staff notes and the decision. `number` comes from
//   the ticket counter, so an appeal copied from a ticket keeps its number and
//   an old ticket link still finds it, and a staff vote points at it with
//   `BanReview.ticketNumber`.
// - BanAppealMessage: one reply in the conversation. The appeal's own text is
//   `BanAppeal.message`.
import { BAN_APPEAL_STATUSES } from "@hype/contracts/ban-appeal";
import { type InferSchemaType, Schema } from "mongoose";

import { legacyField, legacyPlugin } from "../lib/legacy";
import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const banSnapshotSchema = new Schema(
	{
		banId: { default: null, ref: "Ban", type: ObjectId },
		bannedById: { default: null, ref: "User", type: ObjectId },
		expiresAt: { default: null, type: Date },
		issuedAt: { default: null, type: Date },
		permanent: { default: false, type: Boolean },
		reason: { default: "", maxlength: 1000, type: String },
		servers: { default: [], type: [String] },
	},
	{ _id: false }
);

const banAppealNoteSchema = new Schema({
	authorId: { ref: "User", required: true, type: ObjectId },
	createdAt: { default: Date.now, type: Date },
	text: { maxlength: 2000, required: true, type: String },
});

const banAppealSchema = new Schema(
	{
		...legacyField,
		/** Staff member who added it on the player's behalf. */
		addedById: { default: null, ref: "User", type: ObjectId },
		/** The ban when the appeal was sent; null when it was not recorded. */
		ban: { default: null, type: banSnapshotSchema },
		decidedAt: { default: null, type: Date },
		/** Who decided it alone; null when a staff vote or the system did. */
		decidedById: { default: null, ref: "User", type: ObjectId },
		/** Staff's reason; never sent to the player. */
		decisionNote: { default: null, maxlength: 1000, type: String },
		/** The last message, the appeal itself included. */
		lastMessageAt: { required: true, type: Date },
		lastMessageStaff: { default: false, type: Boolean },
		message: { required: true, type: String },
		/** Staff only. */
		notes: { default: [], type: [banAppealNoteSchema] },
		number: { required: true, type: Number, unique: true },
		/** The player's name when they sent it. */
		playerName: { default: "", maxlength: 200, type: String },
		replyCount: { default: 0, type: Number },
		status: {
			default: "new",
			enum: BAN_APPEAL_STATUSES,
			required: true,
			type: String,
		},
		steamId: { default: null, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "ban_appeals", timestamps: true }
);
banAppealSchema.plugin(legacyPlugin);
banAppealSchema.index({ userId: 1, createdAt: -1 });
banAppealSchema.index({ status: 1, createdAt: -1 });
banAppealSchema.index({ createdAt: -1, _id: -1 });

export const BanAppealModel = defineModel("BanAppeal", banAppealSchema);
export type BanAppeal = InferSchemaType<typeof banAppealSchema>;

const banAppealMessageSchema = new Schema(
	{
		...legacyField,
		appealId: { ref: "BanAppeal", required: true, type: ObjectId },
		message: { required: true, type: String },
		/** Posted by staff, or by the site itself. */
		staff: { default: false, type: Boolean },
		steamId: { type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "ban_appeal_messages", timestamps: true }
);
banAppealMessageSchema.plugin(legacyPlugin);
banAppealMessageSchema.index({ appealId: 1, createdAt: 1 });

export const BanAppealMessageModel = defineModel(
	"BanAppealMessage",
	banAppealMessageSchema
);
export type BanAppealMessage = InferSchemaType<typeof banAppealMessageSchema>;
