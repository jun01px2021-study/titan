"use client";

import type { BlueprintOutput, CraftItemDef } from "@hype/contracts/blueprints";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { Button } from "@hype/ui/components/button";
import { useState } from "react";

import { ItemTile } from "@/components/items/item-tile";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { countLabel } from "@/lib/format";
import { qualityColor } from "@/lib/items";

import { Panel } from "./panel";
import { chanceRows, evenChance, formatChance, poolFor } from "./pool";

/** Results shown before "Show all": a trade-up can have hundreds. */
const SHOWN = 20;

function ItemRow({
	item,
	note,
	dim,
	children,
}: {
	item: CraftItemDef;
	note?: string;
	dim?: boolean;
	children?: React.ReactNode;
}) {
	return (
		<li
			className={`flex items-center gap-3 px-4 py-2 ${dim ? "opacity-50" : ""}`}
		>
			<ItemTile item={item} size={40} tooltip={false} />
			<span className="min-w-0 flex-1">
				<span className="block font-medium text-sm">
					<ColouredText text={item.name} />
				</span>
				{note ? (
					<span className="block text-muted-foreground text-xs">{note}</span>
				) : null}
			</span>
			{children}
		</li>
	);
}

/**
 * What can come out of a blueprint. A fixed output is one row; a pool lists
 * every item with its chance (the chances sum to 100%). For a re-roll the
 * item that was put in is shown as out of the pool, and the others share
 * its chance.
 */
export function PoolChances({
	output,
	inputs,
	got,
}: {
	/** The item id the craft made, to mark its row. */
	got?: string;
	output: BlueprintOutput;
	/** The picked items, to take a re-rolled item out of its pool. */
	inputs: readonly CraftItemDef[];
}) {
	const [all, setAll] = useState(false);
	if (output.kind === "fixed") {
		return (
			<Panel aside="always the same" id="bp-pool" title="What comes out">
				<ul className="py-2">
					<ItemRow
						item={output.item}
						note={`${output.item.quality} ${itemTypeName(output.item.type).toLowerCase()}`}
					>
						<span className="font-display font-extrabold text-xl tabular-nums">
							× {output.quantity}
						</span>
					</ItemRow>
				</ul>
				<p className="px-4 pb-3 text-muted-foreground text-xs">
					No chance involved: this blueprint always makes this item.
				</p>
			</Panel>
		);
	}
	const live = poolFor(output, inputs);
	const rows = chanceRows(live);
	const even = evenChance(live);
	// What came out goes first, so it is never behind "Show all".
	const shown = all
		? rows
		: [
				...rows.filter(({ item }) => item.itemId === got),
				...rows.filter(({ item }) => item.itemId !== got),
			].slice(0, SHOWN);
	const out = output.entries.filter((entry) => !live.includes(entry));
	const top = rows[0]?.tenths ?? 1;
	return (
		<Panel
			aside={`1 of ${countLabel(rows.length, `${output.quality} item`)}`}
			id="bp-pool"
			title="What can come out"
		>
			<ul className="py-2">
				{shown.map((row) => (
					<ItemRow
						item={row.item}
						key={row.item.itemId}
						note={row.item.itemId === got ? "This is what you got" : undefined}
					>
						<span
							aria-hidden="true"
							className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted sm:w-48"
						>
							<span
								className="block h-full rounded-full"
								style={{
									backgroundColor: qualityColor(row.item.quality),
									width: `${(row.tenths / top) * 100}%`,
								}}
							/>
						</span>
						<span className="min-w-14 text-right font-semibold text-sm tabular-nums">
							{even ?? formatChance(row.tenths)}
						</span>
					</ItemRow>
				))}
				{out.map((entry) => (
					<ItemRow
						dim
						item={entry.item}
						key={entry.item.itemId}
						note="You put this in, so it cannot come out"
					>
						<span className="w-14 text-right font-semibold text-sm tabular-nums">
							0%
						</span>
					</ItemRow>
				))}
			</ul>
			{shown.length < rows.length ? (
				<div className="px-4 pb-3">
					<Button onClick={() => setAll(true)} size="sm" variant="secondary">
						Show all {rows.length}
					</Button>
				</div>
			) : null}
			<p className="px-4 pb-3 text-muted-foreground text-xs">
				The chances add up to 100%. The server rolls the result when you
				confirm.
				{output.noRepeat && out.length === 0
					? " The item you put in is taken out of this list."
					: ""}
			</p>
		</Panel>
	);
}
