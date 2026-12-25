// Plugins admins upload in the portal (titantf/titan#1749): one row per
// plugin with all its versions, and one row per server that has it or should.
// The files themselves are in the GridFS bucket `plugin_upload_files`, by sha256.
// Rules: apps/server/src/services/servers/plugin-uploads.
import { Schema, type Types } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;
type Id = Types.ObjectId;

const text = (maxlength: number) => ({ default: "", maxlength, type: String });

const versionSchema = new Schema(
	{
		at: { required: true, type: Date },
		author: text(200),
		files: [
			new Schema(
				{
					path: { maxlength: 160, required: true, type: String },
					sha256: { maxlength: 64, required: true, type: String },
					size: { min: 0, required: true, type: Number },
				},
				{ _id: false }
			),
		],
		name: text(200),
		number: { min: 1, required: true, type: Number },
		plugins: [
			new Schema(
				{
					author: text(200),
					description: text(400),
					file: { maxlength: 100, required: true, type: String },
					name: text(200),
					version: text(100),
				},
				{ _id: false }
			),
		],
		version: text(100),
	},
	{ _id: false }
);

const pluginUploadSchema = new Schema(
	{
		/** The version staff picked (`versions[].number`). */
		current: { min: 1, required: true, type: Number },
		/** False once removed: the row and its versions stay. */
		live: { default: true, type: Boolean },
		name: { maxlength: 200, required: true, type: String },
		packIds: { default: [], ref: "ServerConfig", type: [ObjectId] },
		/** Lowercase paths of every kept version: one live upload per file. */
		paths: { default: [], type: [String] },
		revision: { default: 1, type: Number },
		serverIds: { default: [], ref: "GameServer", type: [ObjectId] },
		/**
		 * Set for a plugin the sponsor of a server uploaded (titantf/titan#672):
		 * only that server gets it, while this owner sponsors it. Null = staff's.
		 */
		sponsor: {
			default: null,
			type: new Schema(
				{
					ownerId: { ref: "User", required: true, type: ObjectId },
					serverId: { ref: "GameServer", required: true, type: ObjectId },
				},
				{ _id: false }
			),
		},
		templateIds: { default: [], ref: "ServerTemplate", type: [ObjectId] },
		versions: { default: [], type: [versionSchema] },
	},
	{ collection: "plugin_uploads", timestamps: true, versionKey: false }
);
pluginUploadSchema.index(
	{ paths: 1 },
	{ partialFilterExpression: { live: true }, unique: true }
);

const pluginUploadServerSchema = new Schema(
	{
		/** Why the host could not install the files; "" when it could. */
		error: text(400),
		/** Versions that did not load here. They are not tried again on their own. */
		failed: {
			default: [],
			type: [
				new Schema(
					{
						at: { required: true, type: Date },
						message: text(400),
						number: { required: true, type: Number },
					},
					{ _id: false }
				),
			],
		},
		/** Versions that ran here, last one first. */
		good: { default: [], type: [Number] },
		/** What the host has on disk; null = nothing. */
		installed: { default: null, type: Number },
		/** Start of the first map that ran with the installed version in place. */
		liveSince: { default: null, type: Date },
		/** The version SourceMod last ran. */
		runs: { default: null, type: Number },
		seenAt: { default: null, type: Date },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		uploadId: { ref: "PluginUpload", required: true, type: ObjectId },
	},
	{ collection: "plugin_upload_servers", timestamps: true, versionKey: false }
);
pluginUploadServerSchema.index({ serverId: 1, uploadId: 1 }, { unique: true });
pluginUploadServerSchema.index({ uploadId: 1 });

export const PluginUploadModel = defineModel(
	"PluginUpload",
	pluginUploadSchema
);
export const PluginUploadServerModel = defineModel(
	"PluginUploadServer",
	pluginUploadServerSchema
);

export interface PluginUploadVersionRow {
	at: Date;
	author: string;
	files: { path: string; sha256: string; size: number }[];
	name: string;
	number: number;
	plugins: {
		author: string;
		description: string;
		file: string;
		name: string;
		version: string;
	}[];
	version: string;
}

export interface PluginUploadSponsorRow {
	ownerId: Id;
	serverId: Id;
}

export interface PluginUploadRow {
	_id: Id;
	createdAt: Date;
	current: number;
	live: boolean;
	name: string;
	packIds: Id[];
	paths: string[];
	revision: number;
	serverIds: Id[];
	/** Missing on rows from before sponsors could upload. */
	sponsor?: PluginUploadSponsorRow | null;
	templateIds: Id[];
	updatedAt: Date;
	versions: PluginUploadVersionRow[];
}

export interface PluginUploadServerRow {
	_id: Id;
	error: string;
	failed: { at: Date; message: string; number: number }[];
	good: number[];
	installed: number | null;
	liveSince: Date | null;
	runs: number | null;
	seenAt: Date | null;
	serverId: Id;
	updatedAt: Date;
	uploadId: Id;
}
