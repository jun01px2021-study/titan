// Item styles (#1678), like the styles of a TF2 cosmetic: the owner of one
// copy turns a style on or off, for free and as often as they like. What each
// style does is in @hype/contracts/item-styles; which ones a copy offers and
// what it shows is in ./style-view.ts.
//
// The copy keeps only the ids of the styles that are on
// (`InventoryItem.styles`), never a level. They travel with the copy
// (ITEM_COPY_FIELDS) like its paint, so a traded Admin title shows the level
// of its new owner, or none. Every surface reads them from the copy: the
// inventory (./copy-marks.ts), worn name tags (./name-tags.ts), worn titles
// (../titles/equipped.ts) and the game's loadout section.
import {
	type ItemStyle,
	type ItemStylesView,
	itemStylesOf,
	styledName,
} from "@hype/contracts/item-styles";
import { isTitleItemType, titleText } from "@hype/contracts/player-titles";
import { cleanItemName, InventoryItemModel, mongoose } from "@hype/db";

import { forgetEquippedTitle } from "../titles/equipped";
import { InventoryError } from "./errors";
import { type Id, loadOwned } from "./items";
import { copyStyles, type StyledCopy } from "./style-view";
import { assertNotWrapped, NOT_WRAPPED, refuseIfWrapped } from "./wrapped";

export interface SetItemStyleInput {
	itemId: Id;
	on: boolean;
	/** Owner's SteamID64 (not read for the style itself). */
	steamId?: string | null;
	style: ItemStyle;
	userId: Id;
}

export interface ItemStyleResult {
	/** The copy's `_id`. */
	itemId: string;
	message: string;
	/** The copy's name as it now reads: "Architect Lv 5". */
	name: string;
	/** What the copy offers and shows now, null when nothing. */
	styles: ItemStylesView | null;
	/** Whether the copy is a title: the caller re-sends the game tag. */
	title: boolean;
}

/** What the player is told, by style: with it on and with it off. */
const DONE: Record<ItemStyle, { off: string; on: string }> = {
	level: { off: "no longer shows its level", on: "now shows its level" },
	quiet: { off: "shows its effect again", on: "now hides its effect" },
	still: {
		off: "has its moving colours again",
		on: "now has still colours",
	},
};

/** Why a copy does not offer a style. */
const NOT_OFFERED: Record<ItemStyle, string> = {
	level: "You have no level this item could show.",
	quiet: "This item has no effect to hide.",
	still: "The colours of this item do not move.",
};

/**
 * Turn one style of a copy the owner holds on or off. Only a style the copy
 * offers can be turned on; turning one off always works, also when what it
 * changed is gone (a level that ended, a paint that was removed).
 */
export async function setItemStyle(
	input: SetItemStyleInput
): Promise<ItemStyleResult> {
	const { on, style } = input;
	const userId = new mongoose.Types.ObjectId(String(input.userId));
	const { item, row } = await loadOwned(
		{ steamId: input.steamId ?? "", userId },
		input.itemId
	);
	assertNotWrapped(row, "changed");
	const viewOf = async (picked: readonly string[]) => {
		const wanted: StyledCopy = {
			paint: row.paint,
			styles: picked,
			unusual: row.unusual,
		};
		const [view] = await copyStyles(
			[{ copy: wanted, item }],
			String(userId),
			true
		);
		return view ?? null;
	};
	const before = itemStylesOf(row.styles);
	const styles = await viewOf(
		on ? [...before, style] : before.filter((id) => id !== style)
	);
	if (on && !styles?.offered.includes(style)) {
		throw new InventoryError(409, "NOT_OFFERED", NOT_OFFERED[style]);
	}
	// One conditional write, so no transaction: two styles picked at the same
	// moment both stay.
	const copy = { _id: row._id, userId };
	const done = await InventoryItemModel.updateOne(
		{ ...copy, ...NOT_WRAPPED },
		on ? { $addToSet: { styles: style } } : { $pull: { styles: style } }
	);
	if (done.matchedCount !== 1) {
		await refuseIfWrapped(copy, "changed");
		throw new InventoryError(
			409,
			"ITEM_GONE",
			"This item changed meanwhile. Nothing was changed; try again."
		);
	}
	const title = isTitleItemType(item.type);
	if (title) {
		forgetEquippedTitle(userId);
	}
	const plain = cleanItemName(item.name ?? "");
	const name = styledName(title ? titleText(plain) : plain, styles);
	return {
		itemId: String(row._id),
		message: `${name} ${on ? DONE[style].on : DONE[style].off}.`,
		name,
		styles,
		title,
	};
}

/**
 * Give the copy `userId` holds of the item `to` the paint, styles, title size
 * and own words and Strange count (#1358) of their copy of `from`, unless it has a look of its own: the title of a level
 * that takes the place of the one before (../titles/level-swap.ts). False when
 * they hold no copy of `to`.
 */
export async function carryLook(
	userId: Id,
	items: { from: Id; to: Id },
	session: mongoose.ClientSession
): Promise<boolean> {
	const lookOf = (itemId: Id) =>
		InventoryItemModel.findOne(
			{ itemId, userId },
			{
				customName: 1,
				customText: 1,
				paint: 1,
				strange: 1,
				styles: 1,
				titleSize: 1,
			},
			{ session }
		).lean<{
			_id: mongoose.Types.ObjectId;
			customName?: unknown;
			customText?: unknown;
			paint?: unknown;
			strange?: unknown;
			styles?: string[] | null;
			titleSize?: unknown;
		}>();
	const old = await lookOf(items.from);
	const next = await lookOf(items.to);
	if (!next) {
		return false;
	}
	const look = {
		...(old?.customName && !next.customName
			? { customName: old.customName }
			: {}),
		...(old?.customText && !next.customText
			? { customText: old.customText }
			: {}),
		...(old?.paint && !next.paint ? { paint: old.paint } : {}),
		...(old?.strange && !next.strange ? { strange: old.strange } : {}),
		...(old?.styles?.length && !next.styles?.length
			? { styles: old.styles }
			: {}),
		...(old?.titleSize && !next.titleSize ? { titleSize: old.titleSize } : {}),
	};
	if (Object.keys(look).length > 0) {
		await InventoryItemModel.updateOne(
			{ _id: next._id, userId },
			{ $set: look },
			{ session }
		);
	}
	return true;
}
