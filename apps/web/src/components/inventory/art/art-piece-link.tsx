import { artOfItem, artworkHref } from "@hype/contracts/art-pieces";
import { PuzzleIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import type { InventoryRow } from "@/components/inventory/types";

/** In the window of an art piece you own (#301): the way to its jigsaw. */
export function ArtPieceLink({
	item,
}: {
	item: Pick<InventoryRow, "legacyId" | "wrap">;
}) {
	const art = artOfItem(item.legacyId);
	// A wrapped present is unwrapped first.
	if (!art?.piece || item.wrap) {
		return null;
	}
	return (
		<Link
			className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm hover:bg-muted"
			href={artworkHref(art.artwork) as Route}
		>
			<PuzzleIcon className="size-4 shrink-0" />
			See it in its jigsaw
		</Link>
	);
}
