// The waiting list of the all-server chat line (#163): one row per moment
// worth telling every game server about. The sender
// (apps/server/src/services/social/global-line-sender.ts) takes the rarest
// one every half minute and drops what waited too long.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const globalLineSchema = new Schema(
	{
		/** When it happened, or last happened for repeats joined in one line. */
		at: { required: true, type: Date },
		/** The activity feed's post kind; it writes the words too. */
		kind: { required: true, type: String },
		/** Other players the line names (a wedding has two). */
		others: { default: undefined, type: [String] },
		/** As the feed post's payload. */
		payload: { required: true, type: Schema.Types.Mixed },
		/** The highest goes first. */
		rank: { required: true, type: Number },
		/** The game server whose own chat said it already: it gets no line. */
		saidOn: { type: Schema.Types.ObjectId },
		/** Missing while it waits. */
		sentAt: { type: Date },
		/** The player it is about; none for a line about a season. */
		steamId: { type: String },
	},
	{ collection: "global_lines", minimize: false, versionKey: false }
);
globalLineSchema.index({ sentAt: 1, rank: -1, at: 1 });
globalLineSchema.index({ steamId: 1, kind: 1, sentAt: 1 });
// Sent lines are kept a day, to look up what was said.
globalLineSchema.index({ at: 1 }, { expireAfterSeconds: 86_400 });

export const GlobalLineModel = defineModel("GlobalLine", globalLineSchema);
export type GlobalLineDoc = InferSchemaType<typeof globalLineSchema>;
