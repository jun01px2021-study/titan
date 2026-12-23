"use client";

// The Has side's picker: the trader's own Steam backpack in the site's
// shared item picker (#937). A tile is a toggle. Copies Steam will not trade
// stay listed, greyed out with the reason. Picking moves nothing; the board
// never touches the items themselves.

import type { OwnedItem } from "@hype/contracts/tf2-trading";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCwIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import { RelativeTime } from "@/components/site/relative-time";
import { ownBackpack } from "@/lib/tf2/trading";

import { type BackpackPickerItem, backpackItem } from "./picker-items";
import { tradeError } from "./trade-errors";
import { OUTPOST_KEY } from "./use-trades";

const BACKPACK_KEY = [...OUTPOST_KEY, "backpack"] as const;

export function BackpackItems({
	max,
	onChange,
	onOpenChange,
	open,
	picked,
}: {
	max: number;
	onChange: (next: readonly OwnedItem[]) => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	picked: readonly OwnedItem[];
}) {
	const client = useQueryClient();
	const [hint, setHint] = useState("");
	const backpack = useQuery({
		enabled: open,
		queryFn: () => ownBackpack(),
		queryKey: BACKPACK_KEY,
		retry: false,
		staleTime: 60_000,
	});
	// Asks Steam again, not the board's copy of the last read.
	const again = useMutation({
		mutationFn: () => ownBackpack(true),
		onSuccess: (fresh) => client.setQueryData(BACKPACK_KEY, fresh),
	});
	const error = again.error ?? backpack.error;
	const items = useMemo(
		() => backpack.data?.items.map(backpackItem),
		[backpack.data]
	);
	const ids = useMemo(() => picked.map((item) => item.assetId), [picked]);
	const toggle = ({ owned }: BackpackPickerItem) => {
		setHint("");
		if (ids.includes(owned.assetId)) {
			onChange(picked.filter((other) => other.assetId !== owned.assetId));
		} else if (picked.length >= max) {
			setHint(`A trade has at most ${max} items on this side.`);
		} else {
			onChange([...picked, owned]);
		}
	};
	return (
		<ItemPickerDialog
			description="Tap the items you have for this trade. Only tradable copies can go in."
			empty={
				<p className="text-muted-foreground text-sm">
					No TF2 items in your backpack.
				</p>
			}
			error={backpack.error}
			footer={hint || `${picked.length} of ${max}`}
			items={items}
			loading={backpack.isPending}
			onOpenChange={(next) => {
				setHint("");
				onOpenChange(next);
			}}
			onRetry={() => backpack.refetch()}
			onToggle={toggle}
			open={open}
			picked={ids}
			title="Your backpack"
			toolbar={
				<div className="space-y-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<p className="text-muted-foreground text-xs">
							{backpack.data?.stale ? (
								<>
									Steam didn't answer. This is your backpack from{" "}
									<RelativeTime date={backpack.data.fetchedAt} />.
								</>
							) : null}
						</p>
						<Button
							busy={again.isPending || backpack.isPending}
							onClick={() => again.mutate()}
							size="sm"
							type="button"
							variant="secondary"
						>
							<RefreshCwIcon aria-hidden="true" />
							Refresh from Steam
						</Button>
					</div>
					{error ? (
						<p className="rounded-lg bg-tint p-3 text-sm" role="alert">
							{tradeError(error, "Couldn't read your backpack.")}
						</p>
					) : null}
				</div>
			}
		/>
	);
}
