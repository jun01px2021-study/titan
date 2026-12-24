// Game modes and server configs: which plugins run and what the settings are,
// for all servers, per game mode (kind `pack`) and per server
// (titantf/titan#690, #1746). Templates say which game modes they use. No user
// ids are kept here; who changed what is in the staff log. Secrets are refused
// before a save: they stay in the server's own file.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const part = {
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

/** What a save stores and a version keeps. */
const content = {
	...part,
	description: { default: "", maxlength: 300, trim: true, type: String },
	/** Maps of a game mode with their own plugins and settings. */
	maps: {
		default: [],
		type: [
			new Schema(
				{
					...part,
					map: { maxlength: 63, required: true, trim: true, type: String },
				},
				{ _id: false }
			),
		],
	},
	/** `vsh_*` or whole map names: the maps a game mode is for. */
	matches: { default: [], type: [String] },
	/** Of a game mode; the other kinds are named after what they are for. */
	name: { default: "", maxlength: 60, trim: true, type: String },
};

/* -------------------------------------------------------------------------- */
/* ServerConfig                                                                */
/* -------------------------------------------------------------------------- */
const serverConfigSchema = new Schema(
	{
		...content,
		/** `all`, `pack-<id>` or `server-<game server id>`. */
		key: { immutable: true, required: true, type: String },
		kind: { enum: ["all", "pack", "server"], required: true, type: String },
		/** Counts checks of "do two modes of a template share a map". */
		packChecks: { default: 0, type: Number },
		/** Goes up by one with every save; an edit of an older one is refused. */
		revision: { default: 1, min: 1, required: true, type: Number },
	},
	{ collection: "server_config_levels", timestamps: true, versionKey: false }
);
serverConfigSchema.index({ key: 1 }, { unique: true });
// One game mode per name, whatever its case.
serverConfigSchema.index(
	{ name: 1 },
	{
		collation: { locale: "en", strength: 2 },
		partialFilterExpression: { kind: "pack" },
		unique: true,
	}
);

export const ServerConfigModel = defineModel(
	"ServerConfigLevel",
	serverConfigSchema
);
export type ServerConfigLevel = InferSchemaType<typeof serverConfigSchema>;

/* -------------------------------------------------------------------------- */
/* ServerConfigVersion - every saved version, so a save can be undone.         */
/* -------------------------------------------------------------------------- */
const serverConfigVersionSchema = new Schema(
	{
		...content,
		/** What the save changed, in words. */
		change: { default: "", maxlength: 500, type: String },
		configKey: { required: true, type: String },
		createdAt: { default: Date.now, type: Date },
		revision: { min: 1, required: true, type: Number },
	},
	{ collection: "server_config_versions", versionKey: false }
);
serverConfigVersionSchema.index(
	{ configKey: 1, revision: -1 },
	{ unique: true }
);

export const ServerConfigVersionModel = defineModel(
	"ServerConfigVersion",
	serverConfigVersionSchema
);
export type ServerConfigVersion = InferSchemaType<
	typeof serverConfigVersionSchema
>;
