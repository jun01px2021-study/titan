// The Hunt (#387): one row per hunt and nine per hunt for its cards. A card
// has one copy: `foundBy` is set once, in the transaction that gives the item.
// `serial` names that copy for good, so whoever holds the item with this
// serial holds the card. `placement` says where a card is out now; it is empty
// between two cards (apps/server services/hunt).
import {
	HUNT_CARD_COUNT,
	HUNT_GAP_DEFAULT,
	HUNT_LIMITS,
	HUNT_NUMBER_MAX,
	HUNT_STATES,
	HUNT_THEMES,
} from "@hype/contracts/hunt";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const huntWinnerSchema = new Schema(
	{
		name: { default: "", type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ _id: false }
);

const huntSchema = new Schema(
	{
		endedAt: { default: null, type: Date },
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
		startedAt: { default: null, type: Date },
		state: { default: "draft", enum: HUNT_STATES, type: String },
		theme: { default: "cards", enum: HUNT_THEMES, type: String },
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

const huntCardSchema = new Schema(
	{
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
