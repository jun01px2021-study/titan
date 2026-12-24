// Game contract — items domain: Paint Cans (#1357). `POST /paint`: a player
// paints one of their name tags or titles with one of their Paint Cans, used
// up by the paint (titan-items `paint.sp`). The paint shows in the snapshot:
// a loadout slot's `function` and `gradient` (./items.ts) and the profile
// title's `color` and `gradient`.
import { z } from "zod";

import { ObjectIdString, SteamId64 } from "../common";

/** `POST /paint` body. */
export const ItemPaintBody = z.object({
	/** The Paint Can copy (`inventoryId`). */
	canId: ObjectIdString,
	/** The name tag, title, trail or backbling copy to paint (`inventoryId`). */
	itemId: ObjectIdString,
	/** Custom Paint Can only: "RRGGBB" or "<sweep|pulse> <seconds> <RRGGBB>...". */
	spec: z.string().trim().max(200).optional(),
	steamId: SteamId64,
});

/** `POST /paint` answer. Errors are `{ error: { code, message } }`. */
export const ItemPaintResponse = z.object({
	/** The painted copy. */
	itemId: ObjectIdString,
	/** The line the item now reads, "Paint Color: Pink as Hell". */
	line: z.string(),
	message: z.string(),
	/** The paint's key: a PAINT_CANS key (contracts/item-paint.ts) or "custom". */
	paint: z.string(),
	/** What the item now shows: "RRGGBB" or a gradient spec. */
	spec: z.string(),
});
