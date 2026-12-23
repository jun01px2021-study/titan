"use client";

import { plainText } from "@hype/contracts/colour-codes";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useMutation, useQuery } from "@tanstack/react-query";

import {
	ItemGrid,
	ItemGridSkeleton,
	ItemTile,
} from "@/components/items/item-tile";
import { QueryState } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";

import { INVENTORY_KEY, toastError, useInvalidateInventory } from "./hooks";
import type { CollectionItem, InventoryRow } from "./types";

/** load_available_items_for_collection.php + slot_item.php */
export function SlotDialog({
	item,
	onClose,
}: {
	item: CollectionItem | null;
	onClose: () => void;
}) {
	const invalidate = useInvalidateInventory();
	const copies = useQuery({
		enabled: Boolean(item),
		queryFn: () =>
			api.get<{ items: InventoryRow[] }>(
				`/api/inventory/collection/available/${item?.itemId}`
			),
		queryKey: [...INVENTORY_KEY, "collection-available", item?.itemId],
	});
	const slot = useMutation({
		mutationFn: (id: string) =>
			api.post<{ reward: number }>(`/api/inventory/items/${id}/slot`),
		onError: toastError,
		onSuccess: (res) => {
			toast.success(
				`${item?.quality} ${plainText(item?.name)} was slotted into your collection book${
					res.reward ? ` (+${formatNumber(res.reward)} XP)` : ""
				}.`
			);
			onClose();
			invalidate();
		},
	});

	return (
		<Dialog
			onOpenChange={(open) => (open ? null : onClose())}
			open={Boolean(item)}
		>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Select item to slot</DialogTitle>
					<DialogDescription className="text-destructive">
						The selected item will be permanently removed from your backpack and
						added to your collection book.
					</DialogDescription>
				</DialogHeader>
				<QueryState
					empty={
						<p className="text-muted-foreground text-sm">
							You do not have any items of this type to slot in.
						</p>
					}
					error={copies.error}
					errorTitle="Couldn't load your copies"
					isEmpty={!copies.data?.items.length}
					loading={copies.isPending}
					onRetry={() => copies.refetch()}
					skeleton={<ItemGridSkeleton count={4} />}
				>
					<ItemGrid>
						{copies.data?.items.map((row) => (
							<ItemTile
								disabled={slot.isPending}
								favourite={row.favourite}
								item={row}
								key={row.id}
								onClick={() => slot.mutate(row.id)}
							/>
						))}
					</ItemGrid>
				</QueryState>
			</DialogContent>
		</Dialog>
	);
}
