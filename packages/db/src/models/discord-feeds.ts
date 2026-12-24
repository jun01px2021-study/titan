// Work package: discord feeds
//
// The site's own posts to the community Discord. One row per post, unique per
// feed and key, written before the post is sent, so a restart or a second
// replica never posts the same thing twice. A post Discord refused for now
// (rate limit, outage) waits here for the retry job.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/**
 * Every feed the site posts. Each one has its own webhook setting. "tickets" is
 * every staff alert, "seeds" the calls for players on a server.
 */
export const DISCORD_FEEDS = [
	"activity",
	"announcements",
	"casino",
	"challenges",
	"events",
	"forum",
	"raids",
	"seeds",
	"steam-group",
	"tf2-news",
	"tickets",
	"votes",
	"x",
] as const;
export type DiscordFeed = (typeof DISCORD_FEEDS)[number];

/**
 * sending: being posted now. queued: waits for the retry job. sent: Discord
 * took it. failed: given up. unknown: no answer, so it may have been posted
 * and is never sent again. skipped: it was there before the feed was
 * switched on.
 */
export const DISCORD_FEED_POST_STATES = [
	"sending",
	"queued",
	"sent",
	"failed",
	"unknown",
	"skipped",
] as const;
export type DiscordFeedPostState = (typeof DISCORD_FEED_POST_STATES)[number];

/** Rows are dropped this long after they were made. */
export const DISCORD_FEED_POST_TTL_SECONDS = 90 * 24 * 60 * 60;

const discordFeedPostSchema = new Schema(
	{
		attempts: { default: 0, type: Number },
		/** The message, kept only until it is sent or given up. */
		body: { type: Schema.Types.Mixed },
		createdAt: { default: Date.now, type: Date },
		feed: { enum: DISCORD_FEEDS, required: true, type: String },
		/** What the post is about, e.g. "thread:<id>". */
		key: { required: true, type: String },
		/** The last HTTP status Discord answered a failed try with. */
		lastStatus: { type: Number },
		/** The Discord message id, once sent. */
		messageId: { type: String },
		nextAttemptAt: { type: Date },
		sentAt: { type: Date },
		/** Too late to post after this (an event that has started). */
		staleAt: { required: true, type: Date },
		state: { enum: DISCORD_FEED_POST_STATES, required: true, type: String },
		updatedAt: { default: Date.now, type: Date },
	},
	{ collection: "discord_feed_posts", versionKey: false }
);
discordFeedPostSchema.index({ feed: 1, key: 1 }, { unique: true });
// The retry job: due rows, and rows left in "sending" by a restart.
discordFeedPostSchema.index({ state: 1, nextAttemptAt: 1 });
discordFeedPostSchema.index(
	{ createdAt: 1 },
	{ expireAfterSeconds: DISCORD_FEED_POST_TTL_SECONDS }
);

export const DiscordFeedPostModel = defineModel(
	"DiscordFeedPost",
	discordFeedPostSchema
);
export type DiscordFeedPost = InferSchemaType<typeof discordFeedPostSchema>;

/* -------------------------------------------------------------------------- */
/* DiscordFeedSource: what the site remembers of an outside source it polls.  */
/* -------------------------------------------------------------------------- */
const discordFeedSourceSchema = new Schema(
	{
		checkedAt: { type: Date },
		/** Conditional request headers of the last good answer. */
		etag: { type: String },
		/** Failed checks in a row. */
		failures: { default: 0, type: Number },
		feed: { enum: DISCORD_FEEDS, required: true, type: String },
		lastModified: { type: String },
		/** The first good check: everything listed then counts as old. */
		primedAt: { type: Date },
		/** X: the account's user id, looked up once. */
		remoteId: { type: String },
		/** X: the newest post seen. */
		sinceId: { type: String },
	},
	{ collection: "discord_feed_sources", versionKey: false }
);
discordFeedSourceSchema.index({ feed: 1 }, { unique: true });

export const DiscordFeedSourceModel = defineModel(
	"DiscordFeedSource",
	discordFeedSourceSchema
);
export type DiscordFeedSource = InferSchemaType<typeof discordFeedSourceSchema>;
