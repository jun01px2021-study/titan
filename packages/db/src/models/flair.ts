// Work package: flair (profile cosmetics, `@hype/contracts/flair-catalog`).
//
// What a player wears lives on the Profile (`flair`, see ./core.ts, with the
// schema below). What a player owns lives here: bought and season items in
// FlairUnlock, the legacy medals in the LegacyVeteran roster.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/**
 * Equipped flair (profile cosmetics, `@hype/contracts/flair-catalog`): one
 * catalogue item id per kind, a missing key means nothing worn. Optional, no
 * default, so a player who never equipped anything has no `flair` at all.
 * Only `apps/server/src/services/flair` writes it, after an ownership check.
 * `badgeYear` is the year on a worn Titan 2 Legacy medal, copied from the
 * legacy roster by that same equip. `theme` is a whole profile look (#1616)
 * and `themeOver` the kinds whose own piece shows on top of it. `own` is the
 * worn design of a Titan+ member's own theme (#1783), a copy of the saved one
 * in ./theme-designs.ts. `siteTheme` is the look of the whole website for
 * the player who wears it (#1784).
 */
export const flairLoadoutSchema = new Schema(
	{
		backdrop: { type: String },
		badge: { type: String },
		badgeYear: { type: Number },
		banner: { type: String },
		effect: { type: String },
		frame: { type: String },
		hat: { type: String },
		nameStyle: { type: String },
		nameplate: { type: String },
		own: { type: Schema.Types.Mixed },
		siteOwn: { type: Schema.Types.Mixed },
		siteTheme: { type: String },
		theme: { type: String },
		themeOver: { default: undefined, type: [String] },
	},
	{ _id: false }
);

/**
 * FlairUnlock: one owned flair item, keyed by SteamID64. Unique on
 * (steamId, itemId), so an item is owned once.
 *
 * `source` says how the player got it: "shop" (bought, apps/server/src/
 * services/flair/buy.ts, with `priceCents` and the purchase's `requestId`),
 * "contract" (a season item earned by the season contract turn-in,
 * ./season.ts, or an item earned by finishing contracts, ./earn.ts),
 * "birthday" (./birthday.ts) or another earned source ("battlepass",
 * "achievement": ./earn.ts), or "playtime": hours gave looks until #438, and
 * ./playtime-looks.ts gave the last ones. "mileage" was claimed for loyalty
 * points (#326, services/mileage/claim.ts). Tests and admins may seed rows
 * without one. Medals are never stored here: ./ownership.ts ignores a row
 * that names one.
 */
const flairUnlockSchema = new Schema(
	{
		createdAt: { default: Date.now, immutable: true, type: Date },
		itemId: { required: true, type: String },
		/**
		 * When the unlock became a copy in the player's inventory (#933). From
		 * then on the copy is what they own, and this row only keeps its history.
		 */
		itemisedAt: { type: Date },
		/** Credit cents paid, on a bought item only. */
		priceCents: { min: 0, type: Number },
		/** Idempotency key of the purchase, so a retry answers it again. */
		requestId: { type: String },
		source: { type: String },
		steamId: { required: true, type: String },
	},
	{ collection: "flair_unlocks", versionKey: false }
);
flairUnlockSchema.index({ steamId: 1, itemId: 1 }, { unique: true });
// The rows still to become copies, and which event looks were given out
// (inventory/site-unlocks.ts, inventory/site-items.ts), every few minutes.
flairUnlockSchema.index({ itemId: 1, itemisedAt: 1 });

export const FlairUnlockModel = defineModel("FlairUnlock", flairUnlockSchema);
export type FlairUnlock = InferSchemaType<typeof flairUnlockSchema>;

/** Collection of the legacy roster (packages/migrate writes it with the raw driver). */
export const LEGACY_VETERAN_COLLECTION = "legacy_veterans";

/**
 * LegacyVeteran: one Titan 2 account (the legacy PHP site's `user` table),
 * keyed by SteamID64. The roster behind the legacy medals (flair kind
 * `badge`, `@hype/contracts/flair-legacy`): the server derives who holds a
 * medal from it and never writes it. Only packages/migrate fills it (the
 * roster script and the users phase of the full import), so no request can
 * add anyone.
 *
 * `joinedAt` is null for accounts Titan 2 kept no join date for (`joined =
 * 0`, from before June 2018): they hold the Titan 1 medal. `legacyId` is the
 * Titan 2 `user.id`; when two Titan 2 accounts share a SteamID the lowest id
 * is kept, as the users import does.
 *
 * `firstActivityAt`: for an account without a join date, the first thing the
 * old site recorded of it (#1826, written once from the imported records;
 * absent when there is none).
 */
const legacyVeteranSchema = new Schema(
	{
		firstActivityAt: { type: Date },
		joinedAt: { default: null, type: Date },
		legacyId: { required: true, type: Number },
		steamId: { required: true, type: String },
	},
	{ collection: LEGACY_VETERAN_COLLECTION, versionKey: false }
);
legacyVeteranSchema.index({ steamId: 1 }, { unique: true });

export const LegacyVeteranModel = defineModel(
	"LegacyVeteran",
	legacyVeteranSchema
);
export type LegacyVeteran = InferSchemaType<typeof legacyVeteranSchema>;
