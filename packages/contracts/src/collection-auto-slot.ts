/**
 * Auto slot (#1772): put everything the collection book misses from the
 * backpack into it at once. A slotted copy leaves the backpack until it is
 * taken out again (#1821), so there are two steps, and only the second one
 * changes anything. A section that needs no slotting (`optional`) stays out.
 *
 * - `GET /api/inventory/collection/auto-slot/preview` (`AutoSlotPreview`): the
 *   one copy per missing item that the choices would use.
 * - `POST /api/inventory/collection/auto-slot/jobs` (`CollectionJobRequest`,
 *   answer `BulkJobStart`): slots exactly the confirmed copies as a bulk job
 *   (./bulk-jobs). Every rule is checked again for each copy; one that no
 *   longer fits is skipped and named, never swapped for another.
 *
 * Copies that are in a trade offer or an open trade post, gift wrapped or
 * broken are never used, whatever is chosen. What is listed on the market or
 * held by a game has left the inventory and is never found at all.
 */
import type { ItemCopyDef } from "./inventory";
import type { ItemQuality } from "./items";

/** Which of several copies is used. The first is the default. */
export const AUTO_SLOT_ORDERS = [
	"lowest",
	"highest",
	"oldest",
	"newest",
] as const;
export type AutoSlotOrder = (typeof AUTO_SLOT_ORDERS)[number];

/**
 * Copies to leave alone, all on by default. `changed`: with the player's own
 * text, a resized title or a style they picked.
 */
export const AUTO_SLOT_NEVER = [
	"equipped",
	"favourite",
	"unusual",
	"shiny",
	"painted",
	"changed",
] as const;
export type AutoSlotNever = (typeof AUTO_SLOT_NEVER)[number];

/** Copies one job takes. More than the book has places, and a body fits it. */
export const AUTO_SLOT_MAX = 3000;
/** Highest "more than X copies". */
export const AUTO_SLOT_KEEP_MAX = 999;

/** The rules that hold in the preview and again when a copy is slotted. */
export interface AutoSlotRules {
	/** Only items with more than this many copies; 1 keeps the last one. */
	moreThan: number;
	never: AutoSlotNever[];
}

/** What the preview is asked for. */
export interface AutoSlotChoices extends AutoSlotRules {
	order: AutoSlotOrder;
	/** Null: every rarity. */
	qualities: ItemQuality[] | null;
	/** Section keys of the book. Null: every section. */
	sections: string[] | null;
}

/** Why a missing item the player owns is not offered. */
export const AUTO_SLOT_LEFT = [
	"few",
	"trade",
	"wrapped",
	"broken",
	...AUTO_SLOT_NEVER,
] as const;
export type AutoSlotLeft = (typeof AUTO_SLOT_LEFT)[number];

export interface AutoSlotCopy {
	/** Inventory id of the copy that would be slotted. */
	id: string;
	item: ItemCopyDef;
	/** Copies the player has of it, this one counted. */
	owned: number;
	/** The chosen sections it fills a place in. */
	sections: string[];
	/** XP it pays, the rebirth boost included; 0 when it paid before (#1821). */
	xp: number;
}

export interface AutoSlotSection {
	key: string;
	/** Items of the section that are not in the book yet. */
	missing: number;
	title: string;
}

export interface AutoSlotPreview {
	copies: AutoSlotCopy[];
	/** Missing items the player owns that stay out, counted per reason. */
	left: { count: number; reason: AutoSlotLeft }[];
	/** The chosen sections that miss something, in the book's order. */
	sections: AutoSlotSection[];
}

/** The body of the start route. `key` is made once per press. */
export interface CollectionJobRequest {
	/** The confirmed copies; `itemId` names one that is gone by then. */
	copies: { id: string; itemId: string }[];
	key: string;
	rules: AutoSlotRules;
}

/** A confirmed copy that was not slotted, and why. */
export interface AutoSlotSkipped {
	item: { image: string; itemId: string; name: string; quality: string };
	reason: string;
}
