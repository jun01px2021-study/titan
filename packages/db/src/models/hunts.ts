// The Hunt (#387): one row per hunt and nine per hunt for its cards. A card
// has one copy: `foundBy` is set once, in the transaction that gives the item.
// `serial` names that copy for good, so whoever holds the item with this
// serial holds the card. `placement` says where a card is out now; it is empty
// between two cards. `watch` is the clock of whoever holds the card: a holder
// who stopped playing loses it (#2027). One settings row says what the hunts
// do by themselves (apps/server services/hunt).
import {
	HUNT_CARD_COUNT,
	HUNT_GAP_DEFAULT,
	HUNT_LIMITS,
	HUNT_NUMBER_MAX,
	HUNT_STATES,
	HUNT_THEMES,
} from "@hype/contracts/hunt";
import { HUNT_RUN_DEFAULTS, HUNT_RUN_LIMITS } from "@hype/contracts/hunt-run";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const huntWinnerSchema = new Schema(
	{
		/** The cards they held: nine, or the most when the time was up. */
		cards: { default: HUNT_CARD_COUNT, type: Number },
		name: { default: "", type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ _id: false }
);

const huntSchema = new Schema(
	{
		/** Time our servers were all away: it counts for no holder. */
		downMs: { default: 0, type: Number },
		endedAt: { default: null, type: Date },
		/** It ends then, also when nobody has all nine. */
		endsAt: { default: null, type: Date },
		gapMinutes: {
			...HUNT_LIMITS.gapMinutes,
			default: HUNT_GAP_DEFAULT,
			type: Number,
		},
		name: { required: true, type: String },
		/** When the next card may be hidden. */
		nextAt: { default: null, type: Date },
		/** 1 for the first hunt; its page, items and logs name it so. */
		number: { max: HUNT_NUMBER_MAX, min: 1, required: true, type: Number },
		/** The Iconic item the winner gets; needed to start. */
		prizeItemId: { default: null, ref: "StoreItem", type: ObjectId },
		/** Cards that went back into play from a holder. */
		returns: { default: 0, type: Number },
		startedAt: { default: null, type: Date },
		state: { default: "draft", enum: HUNT_STATES, type: String },
		theme: { default: "cards", enum: HUNT_THEMES, type: String },
		/** The last look at the holders; a long gap counts as `downMs`. */
		tickAt: { default: null, type: Date },
		winner: { default: null, type: huntWinnerSchema },
	},
	{ collection: "hunts", timestamps: true }
);
huntSchema.index({ number: 1 }, { unique: true });
// One hunt runs at a time.
huntSchema.index(
	{ state: 1 },
	{
		name: "one_running",
		partialFilterExpression: { state: "running" },
		unique: true,
	}
);
huntSchema.index({ state: 1, endedAt: -1 });

export const HuntModel = defineModel("Hunt", huntSchema);
export type Hunt = InferSchemaType<typeof huntSchema>;

const huntPlacementSchema = new Schema(
	{
		/** The part of the map in words, as the game server said it. */
		area: { default: null, type: String },
		/** The game server said that the card is there; clues count from here. */
		confirmedAt: { default: null, type: Date },
		/** Names this one hiding place; the claim must name it too. */
		id: { required: true, type: String },
		map: { required: true, type: String },
		placedAt: { required: true, type: Date },
		/** Last time the game server asked for it. */
		seenAt: { default: null, type: Date },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
	},
	{ _id: false }
);

const huntWatchSchema = new Schema(
	{
		/** Seconds of play the holder had on `day` when `idleSince` was set. */
		active: { required: true, type: Number },
		/** UTC day `YYYY-MM-DD`. */
		day: { required: true, type: String },
		/** The holder has the card since then. */
		gotAt: { required: true, type: Date },
		/** The hours of a new holder count from here. */
		graceAt: { required: true, type: Date },
		/** `downMs` of the hunt at `graceAt`. */
		graceDown: { default: 0, type: Number },
		holder: { ref: "User", required: true, type: ObjectId },
		/** `downMs` of the hunt at `idleSince`. */
		idleDown: { default: 0, type: Number },
		/** Nobody who held the card played since then. */
		idleSince: { required: true, type: Date },
		/** Who had it since `idleSince`: getting it back gives no new hours. */
		seen: { default: [], type: [ObjectId] },
		steamId: { required: true, type: String },
		/** The holder got the notice that the card leaves. */
		warnedAt: { default: null, type: Date },
	},
	{ _id: false }
);

const huntCardSchema = new Schema(
	{
		/** Last time it went back into play; the news line of that. */
		backAt: { default: null, type: Date },
		card: { max: HUNT_CARD_COUNT, min: 1, required: true, type: Number },
		foundAt: { default: null, type: Date },
		foundBy: { default: null, ref: "User", type: ObjectId },
		foundMap: { default: null, type: String },
		foundName: { default: null, type: String },
		/** The placement it was found at: a repeated claim gets the same answer. */
		foundPlacement: { default: null, type: String },
		foundSteamId: { default: null, type: String },
		huntId: { ref: "Hunt", required: true, type: ObjectId },
		itemId: { ref: "StoreItem", required: true, type: ObjectId },
		/** The server it was on last: the next one is another, when there is one. */
		lastServerId: { default: null, ref: "GameServer", type: ObjectId },
		placement: { default: null, type: huntPlacementSchema },
		/** Serial of the one copy. */
		serial: { default: null, type: Number },
		watch: { default: null, type: huntWatchSchema },
	},
	{ collection: "hunt_cards", timestamps: true }
);
huntCardSchema.index({ card: 1, huntId: 1 }, { unique: true });
huntCardSchema.index(
	{ serial: 1 },
	{ partialFilterExpression: { serial: { $type: "number" } }, unique: true }
);
huntCardSchema.index(
	{ "placement.id": 1 },
	{
		partialFilterExpression: { "placement.id": { $type: "string" } },
		unique: true,
	}
);

export const HuntCardModel = defineModel("HuntCard", huntCardSchema);
export type HuntCardRow = InferSchemaType<typeof huntCardSchema>;

/** The key of the one settings row. */
export const HUNT_SETTINGS_KEY = "hunt";

const whole = (name: Exclude<keyof typeof HUNT_RUN_LIMITS, "queue">) => ({
	...HUNT_RUN_LIMITS[name],
	default: HUNT_RUN_DEFAULTS[name],
	type: Number,
});

const huntSettingsSchema = new Schema(
	{
		auto: { default: HUNT_RUN_DEFAULTS.auto, type: Boolean },
		/** Staff know that no prize was left after this hunt. */
		emptyAfter: { default: null, type: Number },
		key: { default: HUNT_SETTINGS_KEY, type: String, unique: true },
		lengthDays: whole("lengthDays"),
		newHolderHours: whole("newHolderHours"),
		/** Iconic items for the hunts to come, the next one first. */
		queue: { default: [], type: [{ ref: "StoreItem", type: ObjectId }] },
		restDays: whole("restDays"),
		returnDays: whole("returnDays"),
		returns: { default: HUNT_RUN_DEFAULTS.returns, type: Boolean },
		updatedBy: { default: null, ref: "User", type: ObjectId },
		warnDays: whole("warnDays"),
	},
	{ collection: "hunt_settings", timestamps: true }
);

export const HuntSettingsModel = defineModel(
	"HuntSettings",
	huntSettingsSchema
);
export type HuntSettingsRow = InferSchemaType<typeof huntSettingsSchema>;
