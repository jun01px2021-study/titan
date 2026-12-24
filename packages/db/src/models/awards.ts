/**
 * Awards players paid gems for (#172): one row for each award given to an
 * activity post or a forum thread. A player can give several, also to the same
 * post. Prices are in `@hype/contracts/awards`; `gems` is what was paid.
 */
import { AWARD_IDS } from "@hype/contracts/awards";
import { type InferSchemaType, Schema } from "mongoose";
import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const AWARD_TARGETS = ["post", "thread"] as const;
export type AwardTarget = (typeof AWARD_TARGETS)[number];

const contentAwardSchema = new Schema(
	{
		award: { enum: AWARD_IDS, required: true, type: String },
		gems: { min: 1, required: true, type: Number },
		/** The post or the forum thread; ids never repeat between the two. */
		targetId: { required: true, type: ObjectId },
		targetType: { enum: AWARD_TARGETS, required: true, type: String },
		/** Who gave it. */
		userId: { index: true, ref: "User", required: true, type: ObjectId },
	},
	{ collection: "content_awards", timestamps: true }
);
/** The counts under a page of posts, from the index alone. */
contentAwardSchema.index({ targetId: 1, award: 1 });
/** Who gave them, newest first. */
contentAwardSchema.index({ targetId: 1, createdAt: -1, _id: -1 });

export type ContentAward = InferSchemaType<typeof contentAwardSchema>;
export const ContentAwardModel = defineModel(
	"ContentAward",
	contentAwardSchema
);
