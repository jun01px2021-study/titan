// Work package: events
//
// Feedback on an event that has ended (titantf/titan#389): one row per player
// and event, a rating of 1 to 5 and an optional comment. Only the hosts and
// staff read them. Staff can remove a comment; the rating stays.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const eventFeedbackSchema = new Schema(
	{
		comment: { default: "", type: String },
		eventId: { ref: "Event", required: true, type: ObjectId },
		rating: { max: 5, min: 1, required: true, type: Number },
		/** Staff removed the comment: when, who and why. */
		removedAt: { type: Date },
		removedById: { ref: "User", type: ObjectId },
		removeReason: { type: String },
		steamId: { type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "event_feedback", timestamps: true }
);
// One per player and event; also the ratings of an event.
eventFeedbackSchema.index({ eventId: 1, userId: 1 }, { unique: true });
// Its comments, newest first.
eventFeedbackSchema.index({ eventId: 1, createdAt: -1 });
eventFeedbackSchema.index({ userId: 1 });

export const EventFeedbackModel = defineModel(
	"EventFeedback",
	eventFeedbackSchema
);
export type EventFeedback = InferSchemaType<typeof eventFeedbackSchema>;
