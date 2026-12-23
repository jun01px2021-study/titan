"use client";

import type { SupplyDropAdmin } from "@hype/contracts/supply-drop";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useId, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api } from "@/lib/api-client";

import { ItemThumb, itemName } from "./item-thumb";
import {
	ROTATION_API,
	useDropItemSearch,
	useRotationWrite,
} from "./use-rotation";

/**
 * Search the item catalogue and add items to the drop pool one by one. Each
 * result says why it cannot join (the shop sells it, it is a value item…)
 * or that it is in the pool already.
 */
export function PoolAddDialog({
	full,
	onClose,
}: {
	/** The pool holds its most items. */
	full: boolean;
	onClose: () => void;
}) {
	const searchId = useId();
	const [query, setQuery] = useState("");
	const q = useDebouncedValue(query.trim(), 300);
	const search = useDropItemSearch(q);
	const add = useRotationWrite(
		(item: { id: string; name: string }) =>
			api.post<SupplyDropAdmin>(`${ROTATION_API}/pool`, {
				itemIds: [item.id],
			}),
		(item) => `${item.name} joined the drop pool`
	);
	const items = search.data?.items ?? [];
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			open
		>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Add items to the drop pool</DialogTitle>
					<DialogDescription>
						Only items the shop does not sell can drop. They are picked from the
						next rotation on.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-1">
					<Label htmlFor={searchId}>Search items</Label>
					<Input
						aria-describedby={`${searchId}-hint`}
						autoComplete="off"
						id={searchId}
						onChange={(e) => setQuery(e.target.value)}
						value={query}
					/>
					<p className="text-muted-foreground text-xs" id={`${searchId}-hint`}>
						{full
							? "The pool is full. Remove items before you add more."
							: "Type at least 2 letters of the name."}
					</p>
				</div>
				{q.length >= 2 ? (
					<ul aria-busy={search.isFetching} className="space-y-1">
						{search.isPending ? (
							<li className="p-2 text-muted-foreground text-xs">Searching</li>
						) : null}
						{search.error ? (
							<li className="p-2 text-destructive text-xs">
								The search failed. Type again to retry.
							</li>
						) : null}
						{search.data && items.length === 0 ? (
							<li className="p-2 text-muted-foreground text-xs">
								No item matches.
							</li>
						) : null}
						{items.map((item) => (
							<li
								className="flex items-center justify-between gap-3 rounded-lg bg-tint p-2"
								key={item.id}
							>
								<ItemThumb item={item}>
									{item.blocked ? (
										<p className="text-warning text-xs">{item.blocked}</p>
									) : null}
								</ItemThumb>
								{item.inPool ? (
									<span className="shrink-0 text-muted-foreground text-xs">
										In the pool
									</span>
								) : null}
								{item.inPool || item.blocked ? null : (
									<Button
										aria-label={`Add ${itemName(item)} to the pool`}
										busy={add.isPending}
										className="shrink-0"
										disabled={full}
										onClick={() =>
											add.mutate({ id: item.id, name: itemName(item) })
										}
										size="sm"
									>
										Add
									</Button>
								)}
							</li>
						))}
					</ul>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
