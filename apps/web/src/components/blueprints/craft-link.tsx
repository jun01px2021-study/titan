import { blueprintOfItem } from "@hype/contracts/blueprint-items";
import { HammerIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import type { InventoryRow } from "@/components/inventory/types";

/** In the window of a blueprint you own (#1895): the way to its recipe. */
export function BlueprintCraftLink({
	item,
}: {
	item: Pick<InventoryRow, "legacyId" | "wrap">;
}) {
	const blueprint = blueprintOfItem(item.legacyId);
	// A wrapped present is unwrapped first.
	if (!blueprint || item.wrap) {
		return null;
	}
	return (
		<Link
			className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm hover:bg-muted"
			href={`/blueprints/${blueprint.id}` as Route}
		>
			<HammerIcon className="size-4 shrink-0" />
			Craft with this blueprint
		</Link>
	);
}
