// The theme (sky, light and fog) of each game server's map (titantf/titan#330):
// what the server last reported, and the last choice staff sent it from the
// admin panel. The choices themselves are kept on the server. No user ids are
// kept here; who chose what is in the staff log.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

/** The last choice staff sent: `sm_theme <theme> <where> <map>`. */
const askedTheme = new Schema(
	{
		at: { required: true, type: Date },
		/** Its row in the command queue, which gets the server's answer. */
		commandId: { ref: "RconCommand", required: true, type: ObjectId },
		map: { required: true, type: String },
		theme: { required: true, type: String },
		where: { required: true, type: String },
	},
	{ _id: false }
);

const serverThemesSchema = new Schema(
	{
		always: { default: "", type: String },
		asked: { default: null, type: askedTheme },
		every: { default: "", type: String },
		from: { default: "nobody", type: String },
		map: { default: "", type: String },
		next: { default: "", type: String },
		night: { default: false, type: Boolean },
		now: { default: "", type: String },
		/** Null: the server has not reported yet. */
		reportedAt: { default: null, type: Date },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		theme: { default: "none", type: String },
	},
	{ collection: "server_themes", versionKey: false }
);
serverThemesSchema.index({ serverId: 1 }, { unique: true });

export const ServerThemesModel = defineModel(
	"ServerThemes",
	serverThemesSchema
);
export type ServerThemes = InferSchemaType<typeof serverThemesSchema>;
