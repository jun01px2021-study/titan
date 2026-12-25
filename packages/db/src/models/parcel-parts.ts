// A copy held in a gift parcel (Secret Santa parcels, birthday gifts). The
// inventory row is deleted when the gift is wrapped and re-created with its
// original `_id` when it is opened or returned, by the item gateway
// (apps/server/src/services/inventory/item-gateway-parcel.ts). Every per-copy
// field travels with it (ITEM_COPY_FIELDS), so a copy comes out as it went in.
import { Schema } from "mongoose";

import { itemPetSchema } from "./item-pet";
import { itemTagFields } from "./item-tags";
import {
	itemOriginSchema,
	itemPaintSchema,
	itemTitleSizeSchema,
	itemWrapSchema,
} from "./items";
import { keptWeaponSchema } from "./kept-weapon";

const { ObjectId } = Schema.Types;

export const parcelItemSchema = new Schema(
	{
		/** InventoryItem.customName, customText and strange (#1358), carried through (ITEM_COPY_FIELDS). */
		...itemTagFields,
		/** `_id` of the inventory row that was wrapped; the row is re-created with it. */
		inventoryItemId: { required: true, type: ObjectId },
		itemId: { ref: "StoreItem", required: true, type: ObjectId },
		/** InventoryItem.legacyId, carried through. */
		legacyId: { type: Schema.Types.Mixed },
		/** InventoryItem.level, carried through (ITEM_COPY_FIELDS). */
		level: { max: 100, min: 1, type: Number },
		/** InventoryItem.levelXp (#300), carried through (ITEM_COPY_FIELDS). */
		levelXp: { min: 0, type: Number },
		opensAt: { type: Date }, // InventoryItem.opensAt (#935)
		/** InventoryItem.origin (an earlier gift), carried through (ITEM_COPY_FIELDS). */
		origin: { default: undefined, type: itemOriginSchema },
		/** InventoryItem.paidPrice, carried through (caps the shop buy-back). */
		paidPrice: { min: 0, type: Number },
		/** InventoryItem.paint (a Paint Can's colour, #1357), carried through (ITEM_COPY_FIELDS). */
		paint: { default: undefined, type: itemPaintSchema },
		/** InventoryItem.pet (a pet's genes, name, level and food, #1608), carried through (ITEM_COPY_FIELDS). */
		pet: { default: undefined, type: itemPetSchema },
		quantity: { default: 1, min: 0, type: Number },
		/** InventoryItem.serial, carried through: the copy's item history goes on. */
		serial: { min: 1, type: Number },
		/** InventoryItem.shiny (a Shiny copy, #313), carried through (ITEM_COPY_FIELDS). */
		shiny: { type: Boolean },
		/** InventoryItem.styles (the look its owner picked, #1678), carried through (ITEM_COPY_FIELDS). */
		styles: { default: undefined, type: [String] },
		/** InventoryItem.titleSize (a resized title, #1676), carried through (ITEM_COPY_FIELDS). */
		titleSize: { default: undefined, type: itemTitleSizeSchema },
		/** InventoryItem.unusual (an Unusual title, #1449), carried through (ITEM_COPY_FIELDS). */
		unusual: { min: 1, type: Number },
		/** Shop value when wrapped, cents (Secret Santa checks its minimum on it). */
		valueCents: { default: 0, min: 0, type: Number },
		/** InventoryItem.weapon (a kept MvM weapon, #1348), carried through (ITEM_COPY_FIELDS). */
		weapon: { default: undefined, type: keptWeaponSchema },
		/** InventoryItem.wrap (a Gift Wrap present, #1351), carried through. */
		wrap: { default: undefined, type: itemWrapSchema },
	},
	{ _id: false }
);
