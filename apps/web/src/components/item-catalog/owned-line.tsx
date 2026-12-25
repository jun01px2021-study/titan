"use client";

import type { CatalogRow } from "@hype/contracts/item-catalog-schemas";
import { Button } from "@hype/ui/components/button";
import { CheckCircle2Icon, StoreIcon } from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import {
	EquipButton,
	useEquipDialog,
} from "@/components/inventory/equip-button";
import { useInvalidateInventory } from "@/components/inventory/hooks";
import { ItemNowButton } from "@/components/inventory/item-now-button";
import { useMine } from "@/components/inventory/use-mine";
import { countLabel } from "@/lib/format";

/* The sell form is a chunk of its own, loaded on first open. */
const SellItemDialog = dynamic(
	() =>
		import("@/components/market/sell-item-dialog").then(
			(m) => m.SellItemDialog
		),
	{ ssr: false }
);

/** Lists one of the player's copies, with the sell form opened here. */
function SellCopy({ copyId }: { copyId: string }) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	const invalidate = useInvalidateInventory();
	return (
		<>
			<Button onClick={() => setOpen(true)} size="sm" variant="outline">
				<StoreIcon />
				Sell
			</Button>
			{mounted ? (
				<SellItemDialog
					initialItemId={copyId}
					onListed={invalidate}
					onOpenChange={setOpen}
					open={open}
				/>
			) : null}
		</>
	);
}

/**
 * "You own 2 copies" for a signed-in player who has the item, with Open, Use,
 * Equip and Sell where the item allows them (#1525, #2030). Nothing for visitors, for players
 * without a copy, or while the count is still coming (the line has no empty
 * state to hold a place for).
 */
export function OwnedLine({ item }: { item: CatalogRow }) {
	const data = useMine(item.id);
	const equipping = useEquipDialog();
	if (!(data && data.copies > 0)) {
		return null;
	}
	return (
		<div className="flex flex-wrap items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm">
			<CheckCircle2Icon aria-hidden className="size-4 shrink-0 text-success" />
			<p className="mr-auto">
				You own {countLabel(data.copies, "copy", "copies")}.{" "}
				<Link
					className="font-medium underline underline-offset-4"
					href={`/inventory?item=${item.id}` as Route}
				>
					See in your inventory
				</Link>
			</p>
			<ItemNowButton copy={data.copy} />
			<EquipButton
				item={{
					function: item.effect,
					image: item.image,
					itemId: item.id,
					legacyId: item.legacyId,
					name: item.name,
					quality: item.quality,
					type: item.type,
				}}
				onEquip={equipping.equip}
			/>
			{item.marketable && data.sellableId ? (
				<SellCopy copyId={data.sellableId} />
			) : null}
			{equipping.layer}
		</div>
	);
}
