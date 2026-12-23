// Gift Wrap (#1351) in trade views: a wrapped copy is shown as the present to
// everyone but the player who wrapped it, like the inventory tile and inspect
// view (apps/web/src/components/items/present.ts). `asCopy` (./common.ts)
// draws the present; the item inside (name, picture, serial) does not leave
// the server for them.
import type { Id } from "./common";

/** True when `viewerId` must see this copy as a present. */
export const hidesFrom = (
	wrap: { by?: unknown } | null | undefined,
	viewerId: Id | null
): boolean =>
	Boolean(wrap) && (viewerId === null || String(wrap?.by) !== String(viewerId));
