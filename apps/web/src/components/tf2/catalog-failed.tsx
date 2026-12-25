import type { SlotId } from "./loadout-kit";
import { isTauntSlot } from "./taunt-slots";

/** Stands in the backpack's place when its list did not load. */
export function CatalogFailed({ slot }: { slot: SlotId }) {
	return (
		<div className="flex min-h-48 items-center justify-center rounded-2xl bg-muted/50 p-6 text-muted-foreground text-sm">
			The TF2 {isTauntSlot(slot) ? "taunt" : "item"} list didn't load. Reload
			the page to try again.
		</div>
	);
}
