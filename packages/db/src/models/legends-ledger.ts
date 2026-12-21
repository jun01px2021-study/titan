// The Legends contribution ledger (#870): a permanent statement of who did
// what to a legend, when, where and with what. `legends_damage` keeps one
// running total per player and boss, and `legends_deltas` rows are deleted
// once folded into the pool, so neither can say where or how the damage came.
//
// One row is a bucket: a boss, a player (null for a heal or an order), a kind
// (@hype/contracts/legends-ledger), a Law code, a UTC minute and where it
// happened (server, map, mode, class, weapon, team; null when the game did
// not say). The fold (apps/server/src/services/legends/fold.ts) `$inc`s the
// buckets in the transaction that deletes the folded deltas, so each delta
// counts exactly once and the table grows with play minutes, not with hits.
// Rows are never deleted (no TTL): the statement is the history. The ledger
// starts on its deploy day; totals from before it live only in
// `legends_damage`.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/** Where a pool change came from, carried by a `LegendDelta` to the fold. */
export const legendLedgerSourceSchema = new Schema(
	{
		/** TF2 class of the player at the time (`soldier`). */
		className: { default: null, type: String },
		map: { default: null, type: String },
		/** Game mode from the map prefix (`mvm`, `koth`, `pl`). */
		mode: { default: null, type: String },
		/** Game server; null for the website (a finished contract). */
		serverId: { default: null, ref: "GameServer", type: ObjectId },
		/** `red` | `blu` at the time. */
		team: { default: null, type: String },
		/** Weapon item index as text (`18`). */
		weapon: { default: null, type: String },
	},
	{ _id: false }
);

const legendLedgerSchema = new Schema(
	{
		/** Pool change of the bucket: positive for damage, negative for heals. */
		amount: { default: 0, type: Number },
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		/** The bucket's key within the boss (`legendLedgerBucket`), unique. */
		bucket: { required: true, type: String },
		className: { default: null, type: String },
		/** Law code (`kill`, `capture_point`, `boss_damage`), or null. */
		code: { default: null, type: String },
		/** Deltas folded into the bucket. */
		events: { default: 0, type: Number },
		/** `damage` | `heal` | `kill` | `assist` | `uber` | `legendKill` | `order` | `healPrevented`. */
		kind: { required: true, type: String },
		map: { default: null, type: String },
		/** Start of the UTC minute of the contributions in the bucket. */
		minute: { required: true, type: Date },
		mode: { default: null, type: String },
		serverId: { default: null, ref: "GameServer", type: ObjectId },
		steamId: { default: null, type: String },
		team: { default: null, type: String },
		/** Raw amount behind it: kills, healing points, robot damage, waves lost. */
		units: { default: 0, type: Number },
		userId: { default: null, ref: "User", type: ObjectId },
		weapon: { default: null, type: String },
	},
	{ collection: "legends_ledger", timestamps: true }
);
// The fold's upsert: one row per bucket.
legendLedgerSchema.index({ bossId: 1, bucket: 1 }, { unique: true });
// A boss over time (timeline, breakdowns, its statement, the admin export
// walks it backwards). Cursor pages sort `{ minute: -1, _id: -1 }`, so the
// statement's indexes end in `_id` (docs/CONVENTIONS.md).
legendLedgerSchema.index({ bossId: 1, minute: -1, _id: -1 });
// A player's statement on one boss and across bosses (profile).
legendLedgerSchema.index({ bossId: 1, steamId: 1, minute: -1, _id: -1 });
// A boss's statement of one kind (`?kind=heal`).
legendLedgerSchema.index({ bossId: 1, kind: 1, minute: -1, _id: -1 });
legendLedgerSchema.index({ steamId: 1, minute: -1 });

export const LegendLedgerModel = defineModel(
	"LegendLedger",
	legendLedgerSchema
);
export type LegendLedger = InferSchemaType<typeof legendLedgerSchema>;
