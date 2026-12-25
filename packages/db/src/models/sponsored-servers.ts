// Sponsored servers (titantf/titan#672 S2): one row per registry game server
// that a player sponsors, keyed by the GameServer `_id` instead of its IP.
//
// A row comes from a paid Startup order (`source: "order"`, filled by the
// sponsored-servers-sync job) or is adopted by staff without a ticket or
// order (`source: "adopted"`, #956). Removing a sponsor sets `active` to false
// and keeps the row as history. The XP perks of a sponsored server look the
// sponsor up here (services/servers/sponsored/lookup.ts).
//
// The maps their owners upload are here too: one row per map, from the first
// part to the answer of staff. An approved one gets a `MapAdd` with the same
// `_id`, which holds how far it is on the servers.
import {
	SPONSORED_MAP_REASON_MAX,
	SPONSORED_MAP_STATES,
} from "@hype/contracts/sponsored-map-uploads";
import { SPONSORED_ROLES } from "@hype/contracts/sponsored-server-panel";
import { MAP_FILE_KINDS } from "@hype/contracts/staff-map-adds";
import {
	SPONSOR_NOTE_MAX,
	SPONSORED_CO_ADMINS_MAX,
	SPONSORED_SERVER_PLANS,
	SPONSORED_SERVER_SOURCES,
} from "@hype/contracts/staff-sponsored-servers";
import { type InferSchemaType, Schema, type Types } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const sponsoredServerSchema = new Schema(
	{
		/** False once the sponsor ended or staff removed it; the row stays. */
		active: { default: true, type: Boolean },
		/** SteamIDs the owner lets run the server with them. */
		coAdminSteamIds: {
			default: [],
			type: [String],
			validate: {
				message: `At most ${SPONSORED_CO_ADMINS_MAX} co-admins.`,
				validator: (value: string[]) => value.length <= SPONSORED_CO_ADMINS_MAX,
			},
		},
		/** When the sponsor ended (order over, paid time over, removed). */
		endedAt: { default: null, type: Date },
		/** The sponsored registry server; one row per server. */
		gameServerId: {
			ref: "GameServer",
			required: true,
			type: ObjectId,
			unique: true,
		},
		/** Staff note (why it was adopted, who agreed it). */
		note: {
			default: "",
			maxlength: SPONSOR_NOTE_MAX,
			trim: true,
			type: String,
		},
		/** The Startup order it came from (`source: "order"`). */
		orderId: { default: null, ref: "StartupOrder", type: ObjectId },
		/** Last paid moment; null for no end date. */
		paidUntil: { default: null, type: Date },
		plan: {
			default: "Monthly",
			enum: SPONSORED_SERVER_PLANS,
			type: String,
		},
		/**
		 * Staff member who removed the sponsor. Set, the sync job leaves the
		 * row inactive even while its order is still active.
		 */
		removedById: { default: null, ref: "User", type: ObjectId },
		source: { enum: SPONSORED_SERVER_SOURCES, required: true, type: String },
		startedAt: { default: Date.now, type: Date },
		/** The owner's SteamID64, denormalized. */
		steamId: { default: "", type: String },
		/** The owner (titan user id). */
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "sponsored_servers", timestamps: true }
);
sponsoredServerSchema.index({ active: 1, source: 1 });
sponsoredServerSchema.index({ userId: 1 });

export const SponsoredServerModel = defineModel(
	"SponsoredServer",
	sponsoredServerSchema
);
export type SponsoredServer = InferSchemaType<typeof sponsoredServerSchema>;

const sponsoredMapUploadSchema = new Schema(
	{
		decidedAt: { default: null, type: Date },
		/** Null while open, and when the file check refused it. */
		decidedBy: {
			default: null,
			type: new Schema(
				{
					id: { required: true, type: String },
					name: { default: "", type: String },
				},
				{ _id: false }
			),
		},
		files: {
			default: [],
			type: [
				new Schema(
					{
						/** Parts that are in the private bucket. */
						got: { default: [], type: [Number] },
						kind: { enum: MAP_FILE_KINDS, required: true, type: String },
						name: { maxlength: 80, required: true, type: String },
						/** Of the checked file: only these bytes go to servers. */
						sha256: { default: "", type: String },
						size: { min: 0, required: true, type: Number },
					},
					{ _id: false }
				),
			],
		},
		map: { maxlength: 63, required: true, type: String },
		/** Why it was refused; the uploader reads it. */
		reason: {
			default: "",
			maxlength: SPONSORED_MAP_REASON_MAX,
			type: String,
		},
		/** The sponsored registry server it is for. */
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		state: {
			default: "uploading",
			enum: SPONSORED_MAP_STATES,
			type: String,
		},
		/** When every part was there and the uploader handed it in. */
		submittedAt: { default: null, type: Date },
		uploader: {
			required: true,
			type: new Schema(
				{
					id: { required: true, type: String },
					name: { default: "", type: String },
					role: { enum: SPONSORED_ROLES, required: true, type: String },
					steamId: { default: "", type: String },
				},
				{ _id: false }
			),
		},
	},
	{
		collection: "sponsored_map_uploads",
		timestamps: true,
		versionKey: false,
	}
);
sponsoredMapUploadSchema.index({ serverId: 1, createdAt: -1 });
sponsoredMapUploadSchema.index({ state: 1, submittedAt: 1 });

export const SponsoredMapUploadModel = defineModel(
	"SponsoredMapUpload",
	sponsoredMapUploadSchema
);

/** A stored upload, as `lean()` reads it. */
export interface SponsoredMapUploadRow {
	_id: Types.ObjectId;
	createdAt: Date;
	decidedAt: Date | null;
	decidedBy: { id: string; name: string } | null;
	files: {
		got: number[];
		kind: (typeof MAP_FILE_KINDS)[number];
		name: string;
		sha256: string;
		size: number;
	}[];
	map: string;
	reason: string;
	serverId: Types.ObjectId;
	state: (typeof SPONSORED_MAP_STATES)[number];
	submittedAt: Date | null;
	uploader: {
		id: string;
		name: string;
		role: (typeof SPONSORED_ROLES)[number];
		steamId: string;
	};
}
