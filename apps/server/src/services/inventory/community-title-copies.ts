// Who may make a copy of a community title (#192): only the grant an owner
// opened for the player (services/titles/grants.ts). A chest, a quest, a
// reward, a purchase or a script that names the item gets an error and makes
// nothing. The item gateway asks this before it creates rows.
import { isCommunityTitleKey } from "@hype/contracts/title-keys";

import { InventoryError } from "./errors";
import type { ItemCause } from "./item-history";

/** `ref.type` of a title grant (GRANT_REF in services/titles/one-item.ts). */
const TITLE_GRANT_REF = "TitleGrant";

export function assertTitleCopiesGranted(
	defs: Iterable<{ titleKey?: string | null }>,
	cause: Pick<ItemCause, "ref">
): void {
	if (cause.ref?.type === TITLE_GRANT_REF) {
		return;
	}
	for (const def of defs) {
		if (isCommunityTitleKey(def.titleKey ?? "")) {
			throw new InventoryError(
				409,
				"ITEM_TITLE_MANAGED",
				"Only the owners give a community title, on the player's admin page."
			);
		}
	}
}
