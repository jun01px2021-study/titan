// Game contract — items domain: item styles (#1678). `POST /style`: a player
// turns one style of an item copy they own on or off (titan-items `style.sp`).
// It costs nothing and can be undone. The item detail lists the styles the
// copy offers (`styles`, ./items.ts); a title's shown level comes with its name
// in the profile title ("Architect Lv 5").
import { z } from "zod";

import { ObjectIdString, SteamId64 } from "../common";

/** Equal to ITEM_STYLES of @hype/contracts/item-styles (a server test pins it). */
export const GAME_ITEM_STYLES = ["level", "still", "quiet"] as const;

/** One style a copy offers, in the item detail and the `POST /style` answer. */
export const ItemStyleRow = z.object({
	/** The two choices in words, the default first: "Level hidden", "Show level". */
	choices: z.tuple([z.string(), z.string()]),
	/** The style's id. */
	id: z.enum(GAME_ITEM_STYLES),
	/** Whether the second choice is on. */
	on: z.boolean(),
});

/** `POST /style` body. */
export const ItemStyleBody = z.object({
	/** The copy (`inventoryId`). */
	itemId: ObjectIdString,
	on: z.boolean(),
	steamId: SteamId64,
	style: z.enum(GAME_ITEM_STYLES),
});

/** `POST /style` answer. Errors are `{ error: { code, message } }`. */
export const ItemStyleResponse = z.object({
	itemId: ObjectIdString,
	/** A line for the chat: "Architect Lv 5 now shows its level." */
	message: z.string(),
	/** The copy's name as it now reads: "Architect Lv 5". */
	name: z.string(),
	/** Every style the copy offers, as set now. */
	styles: z.array(ItemStyleRow),
});
