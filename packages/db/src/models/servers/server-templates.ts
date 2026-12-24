// Server templates: a map pool, plugins, settings and game modes that
// staff give to game servers in the admin panel (titantf/titan#690). A server
// is on at most one template; an edit reaches every server of the template at
// its next map change. No user ids are kept here; who changed what is in the
// staff log. Secrets are refused before a save: they stay in the server's own
// file.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

/** What a save stores and a version keeps. */
const content = {
	description: { default: "", maxlength: 300, trim: true, type: String },
	name: { maxlength: 60, required: true, trim: true, type: String },
	/** Game modes (`ServerConfig` of kind `pack`) the template's maps use. */
	packIds: { default: [], type: [{ ref: "ServerConfig", type: ObjectId }] },
	/** Plugin files below `plugins/` without `.smx`, and whether they run. */
	plugins: {
		default: [],
		type: [
			new Schema(
				{
					name: { maxlength: 120, required: true, trim: true, type: String },
					on: { required: true, type: Boolean },
				},
				{ _id: false }
			),
		],
	},
	/** Null: the servers keep their own rotation. */
	poolId: { default: null, ref: "MapPool", type: ObjectId },
	settings: {
		default: [],
		type: [
			new Schema(
				{
					name: { maxlength: 64, required: true, trim: true, type: String },
					/** Not required: an empty value is a value. */
					value: { default: "", maxlength: 200, type: String },
				},
				{ _id: false }
			),
		],
	},
};

/* -------------------------------------------------------------------------- */
/* ServerTemplate                                                              */
/* -------------------------------------------------------------------------- */
const serverTemplateSchema = new Schema(
	{
		...content,
		/** Goes up by one with every save; an edit of an older one is refused. */
		revision: { default: 1, min: 1, required: true, type: Number },
		/** The game servers on this template (each on one template at most). */
		serverIds: { default: [], type: [{ ref: "GameServer", type: ObjectId }] },
		/** Sponsors may pick it for their server; outside the versions. */
		sponsorPick: { default: false, type: Boolean },
	},
	{ collection: "server_templates", timestamps: true, versionKey: false }
);
// One template per name, whatever its case.
serverTemplateSchema.index(
	{ name: 1 },
	{ collation: { locale: "en", strength: 2 }, unique: true }
);
serverTemplateSchema.index({ serverIds: 1 });

export const ServerTemplateModel = defineModel(
	"ServerTemplate",
	serverTemplateSchema
);
export type ServerTemplate = InferSchemaType<typeof serverTemplateSchema>;

/* -------------------------------------------------------------------------- */
/* ServerTemplateVersion - every saved version, so a save can be undone.       */
/* -------------------------------------------------------------------------- */
const serverTemplateVersionSchema = new Schema(
	{
		...content,
		/** What the save changed, in words. */
		change: { default: "", maxlength: 500, type: String },
		createdAt: { default: Date.now, type: Date },
		revision: { min: 1, required: true, type: Number },
		templateId: { ref: "ServerTemplate", required: true, type: ObjectId },
	},
	{ collection: "server_template_versions", versionKey: false }
);
serverTemplateVersionSchema.index(
	{ templateId: 1, revision: -1 },
	{ unique: true }
);

export const ServerTemplateVersionModel = defineModel(
	"ServerTemplateVersion",
	serverTemplateVersionSchema
);
export type ServerTemplateVersion = InferSchemaType<
	typeof serverTemplateVersionSchema
>;
