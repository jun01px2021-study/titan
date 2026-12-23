"use client";

import { plainText } from "@hype/contracts/colour-codes";
import type { CraftBatchResult } from "@hype/contracts/inventory";
import { HammerIcon } from "lucide-react";
import { BatchSummary } from "@/components/core/batch-result";
import { ItemGrid, ItemTile } from "@/components/items/item-tile";
import { countLabel } from "@/lib/format";

/**
 * The answer to one auto craft (#1223): how many sets were crafted, the
 * supply crates' rewards added up by item, and the cards used up.
 */
export function CraftBatchSummary({ result }: { result: CraftBatchResult }) {
	const left = result.possible - result.crafted;
	const cards = result.used.reduce((n, u) => n + u.quantity, 0);
	const items = result.made.reduce((n, m) => n + m.quantity, 0);
	return (
		<BatchSummary
			headline={`Crafted ${countLabel(result.crafted, "set", "sets")} of ${result.title} into ${countLabel(result.crafted, "supply crate", "supply crates")}.`}
			icon={HammerIcon}
			note={
				left > 0
					? `Your cards make ${countLabel(left, "more set", "more sets")}: press Auto craft again.`
					: null
			}
			stats={[
				`${countLabel(cards, "card", "cards")} used`,
				`${countLabel(items, "item", "items")} made`,
				"All added to your inventory",
			]}
			success
		>
			<div className="space-y-1">
				<p className="font-medium text-xs">Made</p>
				<ItemGrid className="max-h-56 overflow-y-auto">
					{result.made.map((m) => (
						<ItemTile
							count={m.quantity}
							item={m.item}
							key={m.item.itemId}
							size="sm"
						/>
					))}
				</ItemGrid>
			</div>
			<div className="space-y-1">
				<p className="font-medium text-xs">Used</p>
				<ul
					aria-label="Cards used"
					className="flex max-h-24 flex-wrap gap-1 overflow-y-auto"
				>
					{result.used.map((u) => (
						<li
							className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground text-xs tabular-nums"
							key={u.item.itemId}
						>
							{plainText(u.item.name)} ×{u.quantity}
						</li>
					))}
				</ul>
			</div>
		</BatchSummary>
	);
}
