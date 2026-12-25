// Gift Wrap (#1351), like TF2's: a shop tool that turns a tradable item you
// own into a present. The present is sent as a gift or traded; its new
// owner unwraps it and the item carries "Gifted by <wrapper>" (the gift
// origin, via `gift_wrap`). The server decides everything
// (apps/server/src/services/inventory/gift-wrap.ts); these are the shapes
// and the words the clients share. zod-free: item tiles import it.
import type { ItemCopyView } from "./item-copy";
import type { ItemGiver } from "./item-origin";

/**
 * StoreItem.function of the Gift Wrap. Not "Item_GiftWrap": every function
 * with "gift" in it counts as a gift card (currency) and could not be
 * traded, listed or given (services/market/tradable.ts).
 */
export const GIFT_WRAP_FUNCTION = "Item_PresentWrap";

/** A wrapped copy as the API sends it (`InventoryRow.wrap`). */
export interface ItemWrapView {
	/** When it was wrapped (ISO). */
	at: string;
	/** The wrapper; null when their profile or inventory is private. */
	by: ItemGiver | null;
	/** Still with the player who wrapped it: they see what is inside. */
	self: boolean;
}

/** `GET /api/inventory/items/:id/wrap`: what the owner may do with Gift Wrap. */
export interface GiftWrapState {
	/** Why this copy cannot be wrapped (null when it can, or when it is a present). */
	blocked: string | null;
	/** Wrapping it takes it off: it is worn and there is no other copy. */
	takesOff: boolean;
	/** Set when the copy is a present. */
	wrap: ItemWrapView | null;
	/** Gift Wraps the owner has. */
	wraps: number;
}

/** `POST /api/inventory/items/:id/wrap`, `/unwrap` and `/send-gift` answer. */
export interface GiftWrapResult {
	itemId: string;
	message: string;
}

/** One copy its owner can wrap now. */
export interface WrappableItem extends ItemCopyView {
	/** When it came into the inventory (ISO). */
	addedAt: string;
	/** The copy (inventory id). */
	id: string;
	image: string;
	itemId: string;
	name: string;
	quality: string;
	type: string;
}

/** `GET /api/inventory/wrappable`: every such copy, newest first. */
export interface WrappableList {
	items: WrappableItem[];
}

/** `GET /api/inventory/items/:id/send-gift?to=`: whether that player can get it. */
export interface GiftSendCheck {
	/** Why the present cannot be sent to them, or null. */
	blocked: string | null;
}

/** The name a present shows instead of the item inside: TF2's own. */
export const PRESENT_NAME = "A Carefully Wrapped Gift";

/** The type a present shows, and the filter that lists presents (#1778). */
export const PRESENT_TYPE = "Present";

/** The picture a present shows instead of the item inside. */
export const PRESENT_IMAGE = "art/items/wrapped-gift.webp";

/** "From <name>" under a present, or a plain line when the wrapper is hidden. */
export const presentFrom = (wrap: Pick<ItemWrapView, "by">): string =>
	wrap.by ? `From ${wrap.by.name}` : "From a secret admirer";
