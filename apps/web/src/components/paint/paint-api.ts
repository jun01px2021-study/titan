// The Paint Can calls (#1357): use a can on an owned item that takes paint, and
// take the paint off again. Both answer with the copy as it is now and a
// line for the toast (`PaintItemResult`).
import type { PaintItemResult } from "@hype/contracts/inventory";

import { api } from "@/lib/api-client";

/** Where one inventory copy's paint lives. */
const paintPath = (itemId: string) =>
	`/api/inventory/items/${encodeURIComponent(itemId)}/paint`;

/**
 * Paint `itemId` (an owned copy that takes paint) with the Paint Can copy `canId`.
 * `spec` is the Custom Paint Can's colour; a preset can brings its own.
 * The can is used up.
 */
export const applyPaint = (itemId: string, canId: string, spec?: string) =>
	api.post<PaintItemResult>(
		paintPath(itemId),
		spec ? { canId, spec } : { canId }
	);

/** Take the paint off `itemId`: it shows its own colour again. */
export const removePaint = (itemId: string) =>
	api.delete<PaintItemResult>(paintPath(itemId));
