// Game domain models: store — owned by the store game domain
// (docs/game/ARCHITECTURE.md §15.2). Wiring in ./index.ts is pre-done.
//
// - GameStoreRefund: one row per refunded `store.consume` (the unique
//   `consumeEventId` makes `store.consume.undelivered` refund at most once, even
//   when two different undelivered events race).
// - CheatCode / CheatCodeLock: cheat code activations (`store.use` kind
//   `cheatCode`) and the per-server / per-player activation lock.
// - PartyPack: a used Party Pack (#1065), +XP for everyone on its server
//   until `expiresAt` (economy boosts.ts reads it).
// - BuddyBond: a used Buddy Bond (#935), +XP for two players near each other.
// - PlayerSpell: a Halloween spell (#1681) that is on for a player's session.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const gameStoreRefundSchema = new Schema(
	{
		/** `<installId>:<seq>` of the refunded `store.consume`. */
		consumeEventId: { required: true, type: String },
		/** InventoryItem granted back. */
		inventoryId: { required: true, type: ObjectId },
		itemId: { ref: "StoreItem", required: true, type: ObjectId },
		reason: { default: "", type: String },
		/** `<installId>:<seq>` of the `store.consume.undelivered` that refunded it. */
		refundEventId: { required: true, type: String },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "game_store_refunds", timestamps: true }
);
gameStoreRefundSchema.index({ consumeEventId: 1 }, { unique: true });
gameStoreRefundSchema.index({ userId: 1, createdAt: -1 });

export const GameStoreRefundModel = defineModel(
	"GameStoreRefund",
	gameStoreRefundSchema
);
export type GameStoreRefund = InferSchemaType<typeof gameStoreRefundSchema>;

/* -------------------------------------------------------------------------- */
/* CheatCode: one activation of a cheat code (`store.use` kind `cheatCode`,   */
/* legacy table `cheatcode`: steamid, type, start, duration, shared). A       */
/* personal code used again while active extends its row (Double XP can also  */
/* be used on the website, #264); a shared code                               */
/* belongs to the server it was used on. Rows are kept one day after they     */
/* end (the 600 s shared cooldown reads the last one), then TTL-deleted.      */
/* -------------------------------------------------------------------------- */
export const CHEAT_CODE_RETENTION_SECONDS = 86_400;

const cheatCodeSchema = new Schema(
	{
		/**
		 * `<installId>:<seq>` of the `store.use` that started it, or
		 * `site:<inventoryId>` when it was used on the website.
		 */
		eventId: { required: true, type: String },
		/** End of the effect; TTL deletes the row a day later. */
		expiresAt: { required: true, type: Date },
		/** Catalogue key (`CHEAT_CODES`, lower case). */
		key: { lowercase: true, required: true, trim: true, type: String },
		kind: { enum: ["personal", "shared"], required: true, type: String },
		/** Player name when it was used (shown for shared codes). */
		name: { default: "", type: String },
		/** Total seconds granted (grows when a personal code is extended). */
		seconds: { min: 1, required: true, type: Number },
		/** Server it was used on (the owner of a shared code); null on the website. */
		serverId: { default: null, ref: "GameServer", type: ObjectId },
		startedAt: { required: true, type: Date },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "game_cheat_codes", timestamps: true }
);
// Active personal codes of a player (snapshot section `cheats`, extend lookup).
cheatCodeSchema.index({ userId: 1, kind: 1, expiresAt: -1 });
// Active / last shared code of a server (server section `cheats`, cooldown).
cheatCodeSchema.index({ serverId: 1, kind: 1, expiresAt: -1 });
cheatCodeSchema.index({ eventId: 1 }, { unique: true });
cheatCodeSchema.index(
	{ expiresAt: 1 },
	{ expireAfterSeconds: CHEAT_CODE_RETENTION_SECONDS }
);

export const CheatCodeModel = defineModel("CheatCode", cheatCodeSchema);
export type CheatCode = InferSchemaType<typeof cheatCodeSchema>;

/* -------------------------------------------------------------------------- */
/* CheatCodeLock: one row per lock key (`server:<id>`, `user:<id>`). The      */
/* activation bumps it first, so two concurrent activations for the same     */
/* server or player write the same row and one of them retries (WriteConflict)*/
/* and then sees the other's code.                                            */
/* -------------------------------------------------------------------------- */
const cheatCodeLockSchema = new Schema(
	{
		key: { required: true, type: String },
		n: { default: 0, type: Number },
	},
	{ collection: "game_cheat_code_locks", timestamps: true }
);
cheatCodeLockSchema.index({ key: 1 }, { unique: true });
cheatCodeLockSchema.index(
	{ updatedAt: 1 },
	{ expireAfterSeconds: CHEAT_CODE_RETENTION_SECONDS }
);

export const CheatCodeLockModel = defineModel(
	"CheatCodeLock",
	cheatCodeLockSchema
);
export type CheatCodeLock = InferSchemaType<typeof cheatCodeLockSchema>;

/* -------------------------------------------------------------------------- */
/* PartyPack: one use of a Party Pack (#1065, `store.consume`): everyone on   */
/* the server it was used on earns +20% XP until `expiresAt`. One live per    */
/* server (the consume takes the CheatCodeLock `partyPack:<serverId>` first). */
/* Rows are TTL-deleted a day after they end.                                 */
/* -------------------------------------------------------------------------- */
export const PARTY_PACK_RETENTION_SECONDS = 86_400;

const partyPackSchema = new Schema(
	{
		/** `<installId>:<seq>` of the `store.consume` that started it. */
		eventId: { required: true, type: String },
		/** End of the boost; TTL deletes the row a day later. */
		expiresAt: { required: true, type: Date },
		/** Player name when it was used. */
		name: { default: "", type: String },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		startedAt: { required: true, type: Date },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "game_party_packs", timestamps: true }
);
// The live Party Pack of a server (boost state, refusal while one runs).
partyPackSchema.index({ serverId: 1, expiresAt: -1 });
partyPackSchema.index({ eventId: 1 }, { unique: true });
partyPackSchema.index(
	{ expiresAt: 1 },
	{ expireAfterSeconds: PARTY_PACK_RETENTION_SECONDS }
);

export const PartyPackModel = defineModel("PartyPack", partyPackSchema);
export type PartyPack = InferSchemaType<typeof partyPackSchema>;

/* -------------------------------------------------------------------------- */
/* BuddyBond: one use of a Buddy Bond (#935). The user and the teammate they  */
/* picked earn +25% XP on this server until `nearUntil`, which `store.buddy`  */
/* moves on while the two are together, and never after `expiresAt`. Rows are */
/* TTL-deleted a day after they end.                                          */
/* -------------------------------------------------------------------------- */
export const BUDDY_BOND_RETENTION_SECONDS = 86_400;

const buddyBondSchema = new Schema(
	{
		buddySteamId: { required: true, type: String },
		/** Null while the teammate has no titan.tf account. */
		buddyUserId: { default: null, ref: "User", type: ObjectId },
		/** `<installId>:<seq>` of the `store.consume` that started it. */
		eventId: { required: true, type: String },
		/** The latest possible end; TTL deletes the row a day later. */
		expiresAt: { required: true, type: Date },
		/** The boost counts up to here. */
		nearUntil: { required: true, type: Date },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "game_buddy_bonds", timestamps: true }
);
buddyBondSchema.index({ eventId: 1 }, { unique: true });
// The live bonds of a server (the XP boost of each player).
buddyBondSchema.index({ serverId: 1, nearUntil: -1 });
buddyBondSchema.index(
	{ expiresAt: 1 },
	{ expireAfterSeconds: BUDDY_BOND_RETENTION_SECONDS }
);

export const BuddyBondModel = defineModel("BuddyBond", buddyBondSchema);
export type BuddyBond = InferSchemaType<typeof buddyBondSchema>;

/* -------------------------------------------------------------------------- */
/* PlayerSpell: the Halloween spell (#1681, `store.consume`) of one kind that */
/* a player has on. It ends with the player's session, which is read from     */
/* GamePresence (services/game/store/spells.ts); an ended row is ignored,     */
/* overwritten by the next use and otherwise TTL-deleted.                     */
/* -------------------------------------------------------------------------- */
export const PLAYER_SPELL_RETENTION_SECONDS = 30 * 86_400;

const playerSpellSchema = new Schema(
	{
		/** `<installId>:<seq>` of the `store.consume` that cast it. */
		eventId: { required: true, type: String },
		/** Item function (`SPELLS`). */
		function: { required: true, type: String },
		/** `SPELL_KINDS`: one spell of a kind is on at a time. */
		kind: { required: true, type: String },
		/** The spell this one took the place of; it comes back on a refund. */
		previous: {
			default: null,
			type: new Schema(
				{
					eventId: { required: true, type: String },
					function: { required: true, type: String },
					usedAt: { required: true, type: Date },
				},
				{ _id: false }
			),
		},
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		steamId: { required: true, type: String },
		usedAt: { required: true, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "game_player_spells", timestamps: true }
);
playerSpellSchema.index({ userId: 1, kind: 1 }, { unique: true });
playerSpellSchema.index(
	{ usedAt: 1 },
	{ expireAfterSeconds: PLAYER_SPELL_RETENTION_SECONDS }
);

export const PlayerSpellModel = defineModel("PlayerSpell", playerSpellSchema);
export type PlayerSpell = InferSchemaType<typeof playerSpellSchema>;
