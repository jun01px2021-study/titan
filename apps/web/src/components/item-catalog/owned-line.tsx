"use client";

import type { CatalogMine } from "@hype/contracts/item-catalog-schemas";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2Icon } from "lucide-react";
import Link from "next/link";

import { useIsSample } from "@/components/site/skullet";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { countLabel } from "@/lib/format";

/**
 * "You own 2 copies" for a signed-in player who has the item, linking to the
 * backpack. Nothing for visitors, for players without a copy, or while the
 * count is still coming (the line has no empty state to hold a place for).
 */
export function OwnedLine({ itemId }: { itemId: string }) {
	const sample = useIsSample();
	const { data: me } = useMe();
	const signedIn = Boolean(me) && !sample;
	const { data } = useQuery({
		enabled: signedIn,
		queryFn: () =>
			api.get<CatalogMine>(
				`/api/items/catalog/${encodeURIComponent(itemId)}/mine`
			),
		queryKey: ["item-catalog", "mine", itemId],
		staleTime: 30_000,
	});
	if (!(signedIn && data && data.copies > 0)) {
		return null;
	}
	return (
		<p className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm">
			<CheckCircle2Icon aria-hidden className="size-4 shrink-0 text-success" />
			<span>
				You own {countLabel(data.copies, "copy", "copies")}.{" "}
				<Link
					className="font-medium underline underline-offset-4"
					href="/inventory"
				>
					Open your inventory
				</Link>
			</span>
		</p>
	);
}
