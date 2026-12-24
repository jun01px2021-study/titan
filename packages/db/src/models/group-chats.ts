// Guild chats and private group chats (#1964).
//   group_chats         - one row per chat; a guild's has the guild's own id
//   group_chat_members  - a player's place in a chat. For a group it IS the
//                         membership. For a guild it only keeps what they read
//                         and muted: who is in is asked from `guild_members`.
//   group_chat_messages - the messages of both
//   group_chat_invites  - open, declined, and who left (no silent re-adding)
//   group_chat_reads    - who read up to where and when (TTL)
//   group_chat_signals  - "something changed", with who may know (TTL)
// Access is decided in one place, apps/server services/social/groups/access.ts.
import {
	GROUP_CHAT_NAME_MAX,
	GROUP_CHAT_READ_DAYS,
} from "@hype/contracts/group-chats-limits";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;
const DAY_SECONDS = 24 * 60 * 60;

export const GROUP_CHAT_KINDS = ["guild", "group"] as const;
export type GroupChatKind = (typeof GROUP_CHAT_KINDS)[number];

const isGroup = function (this: { kind?: string }) {
	return this.kind === "group";
};

const groupChatSchema = new Schema(
	{
		createdAt: { default: () => new Date(), type: Date },
		kind: { enum: GROUP_CHAT_KINDS, required: true, type: String },
		lastAt: { default: () => new Date(), type: Date },
		lastMessageId: { type: ObjectId },
		/** Members of a group now; a guild counts its own. */
		memberCount: { default: 0, min: 0, type: Number },
		/** Of a group; a guild chat wears the guild's name. */
		name: { maxlength: GROUP_CHAT_NAME_MAX, required: isGroup, type: String },
		ownerId: { ref: "User", required: isGroup, type: ObjectId },
		/** The group's picture: its `media_uploads` row and public address. */
		pictureId: { type: ObjectId },
		pictureUrl: { type: String },
		/** Number of the newest message; each send takes the next one. */
		seq: { default: 0, type: Number },
	},
	{ collection: "group_chats", versionKey: false }
);
groupChatSchema.index({ ownerId: 1 });

const groupChatMemberSchema = new Schema(
	{
		chatId: { ref: "GroupChat", required: true, type: ObjectId },
		/** For a guild, `guild_members.joinedAt` this row was made for. */
		joinedAt: { required: true, type: Date },
		kind: { enum: GROUP_CHAT_KINDS, required: true, type: String },
		/** No notifications, but for a mention. */
		muted: { default: false, type: Boolean },
		readAt: { default: null, type: Date },
		readSeq: { default: 0, type: Number },
		/** A guild leader stopped them from writing. Outlives leaving. */
		silencedAt: { default: null, type: Date },
		/** They see messages above this one: those from when they joined. */
		sinceSeq: { required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "group_chat_members", versionKey: false }
);
groupChatMemberSchema.index({ chatId: 1, userId: 1 }, { unique: true });
groupChatMemberSchema.index({ userId: 1, kind: 1 });
// The longest member takes over from an owner who leaves.
groupChatMemberSchema.index({ chatId: 1, joinedAt: 1, _id: 1 });

const mentionSchema = new Schema(
	{
		length: { required: true, type: Number },
		start: { required: true, type: Number },
		steamId: { required: true, type: String },
	},
	{ _id: false }
);

const groupMessageSchema = new Schema(
	{
		chatId: { ref: "GroupChat", required: true, type: ObjectId },
		createdAt: { default: () => new Date(), type: Date },
		mentions: { default: undefined, type: [mentionSchema] },
		/** Taken down by a leader; the text is no longer sent to anyone. */
		removedAt: { default: null, type: Date },
		removedById: { ref: "User", select: false, type: ObjectId },
		senderId: { ref: "User", required: true, type: ObjectId },
		seq: { required: true, type: Number },
		text: { required: true, type: String },
	},
	{ collection: "group_chat_messages", versionKey: false }
);
groupMessageSchema.index({ chatId: 1, seq: -1 }, { unique: true });
// The last message before a player joined.
groupMessageSchema.index({ chatId: 1, createdAt: -1 });
groupMessageSchema.index({ senderId: 1, _id: -1 });
groupMessageSchema.index({ removedById: 1 }, { sparse: true });
groupMessageSchema.index({ "mentions.steamId": 1 }, { sparse: true });

export const GROUP_INVITE_STATES = ["open", "declined", "left"] as const;

const groupInviteSchema = new Schema(
	{
		at: { default: () => new Date(), type: Date },
		byId: { ref: "User", required: true, type: ObjectId },
		chatId: { ref: "GroupChat", required: true, type: ObjectId },
		state: { default: "open", enum: GROUP_INVITE_STATES, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "group_chat_invites", versionKey: false }
);
groupInviteSchema.index({ chatId: 1, userId: 1 }, { unique: true });
groupInviteSchema.index({ userId: 1, state: 1, at: -1 });
groupInviteSchema.index({ byId: 1 });

/** Messages above `fromSeq` up to `toSeq` were read at `at`, ticks on. */
const groupReadSchema = new Schema(
	{
		at: { required: true, type: Date },
		chatId: { ref: "GroupChat", required: true, type: ObjectId },
		fromSeq: { required: true, type: Number },
		toSeq: { required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "group_chat_reads", versionKey: false }
);
groupReadSchema.index({ chatId: 1, toSeq: 1 });
groupReadSchema.index({ userId: 1 });
groupReadSchema.index(
	{ at: 1 },
	{ expireAfterSeconds: GROUP_CHAT_READ_DAYS * DAY_SECONDS }
);

/** Seconds a signal lives before MongoDB removes it. */
export const GROUP_SIGNAL_TTL_SECONDS = 60;

/**
 * One change of a chat, for the live updates. `audience` is who was in when
 * it was written, plus a player who was just taken out: their open page asks
 * again and is refused. It carries no text and no names.
 */
const groupSignalSchema = new Schema(
	{
		audience: { default: [], type: [ObjectId] },
		chatId: { required: true, type: ObjectId },
		createdAt: { default: () => new Date(), type: Date },
		kind: { enum: ["changed", "typing"], required: true, type: String },
		/** Who types. */
		userId: { ref: "User", type: ObjectId },
	},
	{ collection: "group_chat_signals", versionKey: false }
);
groupSignalSchema.index({ chatId: 1, kind: 1, createdAt: -1 });
groupSignalSchema.index({ userId: 1 }, { sparse: true });
groupSignalSchema.index(
	{ createdAt: 1 },
	{ expireAfterSeconds: GROUP_SIGNAL_TTL_SECONDS }
);

export const GroupChatModel = defineModel("GroupChat", groupChatSchema);
export const GroupChatMemberModel = defineModel(
	"GroupChatMember",
	groupChatMemberSchema
);
export const GroupMessageModel = defineModel(
	"GroupMessage",
	groupMessageSchema
);
export const GroupInviteModel = defineModel("GroupInvite", groupInviteSchema);
export const GroupReadModel = defineModel("GroupRead", groupReadSchema);
export const GroupSignalModel = defineModel("GroupSignal", groupSignalSchema);

export type GroupChatDoc = InferSchemaType<typeof groupChatSchema>;
export type GroupChatMemberDoc = InferSchemaType<typeof groupChatMemberSchema>;
export type GroupMessageDoc = InferSchemaType<typeof groupMessageSchema>;
export type GroupInviteDoc = InferSchemaType<typeof groupInviteSchema>;
