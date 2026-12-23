// The live console of the game servers (titantf/titan#1748). Lines are cleaned
// before they get here: no passwords, keys, tokens or webhook addresses, and
// player addresses masked.
import {
	CONSOLE_KEEP_DAYS,
	CONSOLE_KINDS,
	CONSOLE_MOD_ACCESS,
} from "@hype/contracts/server-console";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

const consoleLine = new Schema(
	{
		/** Who sent the command (display name); absent for the server's own lines. */
		by: { type: String },
		k: { enum: CONSOLE_KINDS, required: true, type: String },
		t: { required: true, type: Number },
		x: { default: "", type: String },
	},
	{ _id: false }
);

/** One batch of lines; line `i` has number `first + i`. */
const serverConsoleBatchSchema = new Schema(
	{
		at: { required: true, type: Date },
		first: { required: true, type: Number },
		last: { required: true, type: Number },
		lines: { default: [], type: [consoleLine] },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
	},
	{ collection: "server_console_lines", versionKey: false }
);
serverConsoleBatchSchema.index({ serverId: 1, last: 1 }, { unique: true });
serverConsoleBatchSchema.index(
	{ at: 1 },
	{ expireAfterSeconds: CONSOLE_KEEP_DAYS * 86_400 }
);
export const ServerConsoleBatchModel = defineModel(
	"ServerConsoleBatch",
	serverConsoleBatchSchema
);

/** One row per server: how far its lines count, who watches, its webhook. */
const serverConsoleSchema = new Schema(
	{
		/** When the server last sent a batch, also an empty one. */
		lastAt: { default: null, type: Date },
		lastBatch: { default: "", type: String },
		/** Number of the newest line; only goes up. */
		lineSeq: { default: 0, type: Number },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		/** Staff have the console open until then; the feed sends more often. */
		watchedUntil: { default: null, type: Date },
		/** Newest line that was looked at for Discord. */
		webhookCursor: { default: 0, type: Number },
		webhookFailures: { default: 0, type: Number },
		webhookKinds: { default: [], type: [String] },
		/** No post before this time: the gap between posts, and one sender at a time. */
		webhookNextAt: { default: null, type: Date },
		/** The Discord address, encrypted; "" = none. Never sent to a browser. */
		webhookSealed: { default: "", select: false, type: String },
		webhookSet: { default: false, type: Boolean },
	},
	{ collection: "server_consoles", versionKey: false }
);
serverConsoleSchema.index({ serverId: 1 }, { unique: true });
export const ServerConsoleModel = defineModel(
	"ServerConsole",
	serverConsoleSchema
);
export type ServerConsole = InferSchemaType<typeof serverConsoleSchema>;

export const SERVER_CONSOLE_ACCESS_KEY = "access";

/** What moderators may do in the console; one row, set by an owner. */
const serverConsoleAccessSchema = new Schema(
	{
		key: { required: true, type: String, unique: true },
		mods: { default: "none", enum: CONSOLE_MOD_ACCESS, type: String },
	},
	{ collection: "server_console_access", versionKey: false }
);
export const ServerConsoleAccessModel = defineModel(
	"ServerConsoleAccess",
	serverConsoleAccessSchema
);
