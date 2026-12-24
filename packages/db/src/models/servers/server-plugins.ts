// The plugins of each game server (titantf/titan#690): what the server last
// reported loading and when it last read which plugins are off. Which ones are
// off is worked out from the All servers template, the server's template and
// its exceptions (services/servers/templates/resolve). No user ids are kept
// here; who switched what is in the staff log.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

/** One plugin as the server reported it (`PluginReportEntry` of the game contract). */
const reportedPlugin = new Schema(
	{
		error: { default: "", type: String },
		file: { required: true, type: String },
		name: { default: "", type: String },
		status: {
			enum: ["running", "failed", "disabled"],
			required: true,
			type: String,
		},
		version: { default: "", type: String },
	},
	{ _id: false }
);

const serverPluginsSchema = new Schema(
	{
		/**
		 * Files (relative to `plugins/`) staff switched off one by one before the
		 * exceptions (#1746). Nothing adds to it; an exception that has the plugin
		 * on wins over it.
		 */
		off: { default: [], type: [String] },
		/** When `off` last changed. */
		offChangedAt: { default: null, type: Date },
		/** The last report, as sent; replaced by the next one. */
		plugins: { default: [], type: [reportedPlugin] },
		/** When the server last read what is off, and the revision it got. */
		readAt: { default: null, type: Date },
		readRevision: { default: null, type: Number },
		/** Null: the server has not reported yet. */
		reportedAt: { default: null, type: Date },
		/**
		 * The server template the server applied at the start of the reported
		 * map (titantf/titan#690); null when none or not said.
		 */
		reportedTemplateId: { default: null, type: ObjectId },
		reportedTemplateRevision: { default: null, type: Number },
		/** Counted the switches of `off`; it stays so the sum never goes down. */
		revision: { default: 0, min: 0, required: true, type: Number },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		/**
		 * Goes up by one when the plugins of all servers, of the server's
		 * template or of the server were saved; the server reads `revision + templateChanges`.
		 */
		templateChanges: { default: 0, min: 0, type: Number },
	},
	{ collection: "server_plugins", versionKey: false }
);
serverPluginsSchema.index({ serverId: 1 }, { unique: true });

export const ServerPluginsModel = defineModel(
	"ServerPlugins",
	serverPluginsSchema
);
export type ServerPlugins = InferSchemaType<typeof serverPluginsSchema>;
