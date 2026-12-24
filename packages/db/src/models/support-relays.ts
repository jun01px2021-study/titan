// Work package: support (relays)
//
// Staff replies and closes of a ticket opened from Discord or Steam chat,
// waiting to be sent back to the player there: by DM from the Discord bot's
// presence service, or in Steam chat by the Steam bot. Each bot fetches its
// own channel's rows (claiming them for a while so two pollers never send
// one twice) and marks each one sent or failed. Rows go away on their own a
// week after they were made (TTL), sent or not.
//
// The Discord DM "your account was deleted" (account deletion runs, #205)
// goes the same way, without a ticket, and so does a guild invite for a player
// who lets the bot message them (#717).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const SUPPORT_RELAY_CHANNELS = ["discord", "steam"] as const;
export type SupportRelayChannel = (typeof SUPPORT_RELAY_CHANNELS)[number];

/** A relay is tried this many times (about four hours), then left as failed. */
export const SUPPORT_RELAY_MAX_ATTEMPTS = 8;
/** Rows (sent or not) are dropped this long after they were made. */
export const SUPPORT_RELAY_TTL_SECONDS = 7 * 24 * 60 * 60;

const supportRelaySchema = new Schema(
	{
		attempts: { default: 0, type: Number },
		channel: { enum: SUPPORT_RELAY_CHANNELS, required: true, type: String },
		/** A poller has it until then; after that it may be fetched again. */
		claimedUntil: { default: null, type: Date },
		/**
		 * The guild invite (guild_pending) this DM is about: the bot adds Accept
		 * and Decline, and it only goes out while the invite is open.
		 */
		guildInviteId: { default: null, ref: "GuildPending", type: ObjectId },
		/** "pending" until a bot says it was sent, or gave up ("failed"). */
		state: {
			default: "pending",
			enum: ["pending", "sent", "failed"],
			type: String,
		},
		/** Where it goes: a Discord user id or a SteamID64. */
		target: { required: true, type: String },
		/** The plain-text message, ready to send. */
		text: { required: true, type: String },
		/** The record it answers; null for a notice that is not about one. */
		ticketId: { default: null, ref: "SupportTicket", type: ObjectId },
		/** Its number, whatever its kind (#1629); absent on older rows. */
		ticketNumber: { type: Number },
	},
	{ collection: "support_relays", timestamps: true, versionKey: false }
);
supportRelaySchema.index({ channel: 1, state: 1, claimedUntil: 1 });
supportRelaySchema.index(
	{ createdAt: 1 },
	{ expireAfterSeconds: SUPPORT_RELAY_TTL_SECONDS }
);

export const SupportRelayModel = defineModel(
	"SupportRelay",
	supportRelaySchema
);
export type SupportRelay = InferSchemaType<typeof supportRelaySchema>;
