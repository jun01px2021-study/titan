// The files each game server last reported besides its plugins
// (titantf/titan#1076): names, sizes and times, never contents. On its own,
// not in server_plugins: that collection is read whole for the staff lists.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

/** One file as the server reported it (`ServerFileEntry` of the game contract). */
const reportedFile = new Schema(
	{
		changedAt: { default: null, type: Date },
		/** Phrases: the languages that also have this file. */
		languages: { default: [], type: [String] },
		path: { required: true, type: String },
		size: { min: 0, required: true, type: Number },
	},
	{ _id: false }
);

const serverFilesSchema = new Schema(
	{
		/** The last list, joined from its parts; replaced by the next one. */
		files: { default: [], type: [reportedFile] },
		/** Files the server left out of it, or did not send yet. */
		more: { default: 0, min: 0, type: Number },
		reportedAt: { required: true, type: Date },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
	},
	{ collection: "server_files", versionKey: false }
);
serverFilesSchema.index({ serverId: 1 }, { unique: true });

export const ServerFilesModel = defineModel("ServerFiles", serverFilesSchema);
export type ServerFiles = InferSchemaType<typeof serverFilesSchema>;
