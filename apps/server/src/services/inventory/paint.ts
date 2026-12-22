// Paint Cans (#1357), like TF2's paint. The owner spends one Paint Can on a
// name tag or title copy they hold: the copy's `paint` (its can's key and
// colour spec, @hype/contracts/item-paint) replaces whatever paint it had.
// The Custom Paint Can takes the owner's own colour or gradient (`spec`).
// Removing the paint gives the copy its own colour back; the can stays used.
//
// One transaction per paint: the can is consumed (item history `used`, ref
// the painted copy) and the copy painted together, so a can is never spent
// without the paint or the other way round. The paint travels with the copy
// (ITEM_COPY_FIELDS). Every surface reads it from the copy: the inventory
// (./copy-marks.ts), worn name tags (./name-tags.ts), worn titles
// (../titles/equipped.ts) and the game's loadout section.
import {
	CUSTOM_PAINT_KEY,
	isPaintableItemType,
	paintCanKeyOf,
	paintFromCan,
	paintName,
} from "@hype/contracts/item-paint";
import { isTitleItemType } from "@hype/contracts/player-titles";
import { InventoryItemModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { forgetEquippedTitle } from "../titles/equipped";
import { InventoryError } from "./errors";
import { consume, type Id, loadOwned, type Owner } from "./items";
import { assertNotWrapped, NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;

/** `InventoryItem.paint` as stored. */
export interface StoredItemPaint {
	at: Date;
	key: string;
	spec: string;
}

export interface ApplyPaintInput {
	/** The Paint Can copy to spend. */
	canId: Id;
	/** The name tag or title copy to paint. */
	itemId: Id;
	/** The colour of a Custom Paint Can: "RRGGBB" or a gradient spec. */
	spec?: string | null;
	/** Owner's SteamID64 (not read for the paint itself). */
	steamId?: string | null;
	userId: Id;
}

export interface RemovePaintInput {
	itemId: Id;
	steamId?: string | null;
	userId: Id;
}

export interface PaintResult {
	/** The painted (or unpainted) copy's `_id`. */
	itemId: string;
	message: string;
	/** The paint now on the copy, null after a removal. */
	paint: StoredItemPaint | null;
	/** Whether the copy is a title: the caller re-sends the game tag. */
	title: boolean;
}

const oid = (id: Id): ObjectId => new mongoose.Types.ObjectId(String(id));

const ownerOf = (input: { steamId?: string | null; userId: Id }): Owner => ({
	steamId: input.steamId ?? "",
	userId: input.userId,
});

const notPaintable = () =>
	new InventoryError(
		409,
		"NOT_PAINTABLE",
		"Only name tags and titles can be painted."
	);

const itemGone = () =>
	new InventoryError(
		409,
		"ITEM_GONE",
		"This item changed meanwhile. Nothing was spent or changed; try again."
	);

/** Set (or with null, remove) the paint of a plain copy the owner holds. */
async function writePaint(
	rowId: Id,
	userId: ObjectId,
	paint: StoredItemPaint | null,
	session: mongoose.ClientSession
): Promise<boolean> {
	const done = await InventoryItemModel.updateOne(
		{ _id: rowId, userId, ...NOT_WRAPPED },
		paint ? { $set: { paint } } : { $unset: { paint: 1 } },
		{ session }
	);
	return done.matchedCount === 1;
}

/**
 * Paint one of the owner's name tags or titles with one of their Paint Cans.
 * A copy that is already painted is painted over. The Custom Paint Can needs
 * `spec`; a preset can ignores it.
 */
export async function applyPaint(input: ApplyPaintInput): Promise<PaintResult> {
	if (String(input.canId) === String(input.itemId)) {
		throw notPaintable();
	}
	const owner = ownerOf(input);
	const userId = oid(input.userId);
	const result = await withTransaction(async (session) => {
		const target = await loadOwned(owner, input.itemId, session);
		if (!isPaintableItemType(target.item.type)) {
			throw notPaintable();
		}
		assertNotWrapped(target.row, "painted");
		const can = await loadOwned(owner, input.canId, session);
		const key = paintCanKeyOf(can.item);
		if (!key) {
			throw new InventoryError(
				400,
				"NOT_A_PAINT_CAN",
				"That item is not a Paint Can."
			);
		}
		assertNotWrapped(can.row, "used");
		const picked = paintFromCan(key, input.spec);
		if (!picked) {
			throw new InventoryError(
				400,
				"INVALID_PAINT",
				key === CUSTOM_PAINT_KEY
					? "Pick a colour (RRGGBB) or a gradient of 2 to 8 colours for the Custom Paint Can."
					: "This Paint Can's colour is unknown. Please tell staff."
			);
		}
		await consume(owner, can.row._id, session, {
			event: "used",
			ref: { id: target.row._id, type: "InventoryItem" },
			via: "applied",
		});
		const paint: StoredItemPaint = { at: new Date(), ...picked };
		if (!(await writePaint(target.row._id, userId, paint, session))) {
			throw itemGone();
		}
		return {
			itemId: String(target.row._id),
			message: `Painted ${paintName(picked)}.`,
			paint,
			title: isTitleItemType(target.item.type),
		};
	});
	if (result.title) {
		forgetEquippedTitle(userId);
	}
	return result;
}

/** Take the paint off one of the owner's copies. The can is not given back. */
export async function removePaint(
	input: RemovePaintInput
): Promise<PaintResult> {
	const owner = ownerOf(input);
	const userId = oid(input.userId);
	const result = await withTransaction(async (session) => {
		const { item, row } = await loadOwned(owner, input.itemId, session);
		if (!row.paint) {
			throw new InventoryError(
				409,
				"NOT_PAINTED",
				"This item has no paint to remove."
			);
		}
		assertNotWrapped(row, "changed");
		if (!(await writePaint(row._id, userId, null, session))) {
			throw itemGone();
		}
		return {
			itemId: String(row._id),
			message: "Paint removed. The item shows its own colour again.",
			paint: null,
			title: isTitleItemType(item.type),
		};
	});
	if (result.title) {
		forgetEquippedTitle(userId);
	}
	return result;
}
