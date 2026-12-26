"use client";

import { itemSearchMatcher, itemSearchText } from "@hype/contracts/item-search";
import { itemTypeName } from "@hype/contracts/item-type-names";
import {
	SUPPLY_DROP_LIMITS,
	type SupplyDropAdmin,
	type SupplyDropPoolEntry,
} from "@hype/contracts/supply-drop";
import { Button } from "@hype/ui/components/button";
import { ListReset } from "@hype/ui/components/list-reset";
import { useState } from "react";

import { useSearchText } from "@/components/admin/content/use-search-text";
import {
	IN_PLACE,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { ListBar } from "@/components/items/picker/list-bar";
import { formatNumber } from "@/lib/format";

import { PoolAddDialog } from "./pool-add-dialog";
import { PoolRow } from "./pool-row";

/** "" shows every item. */
type Show = "" | "ready" | "blocked";

const SHOWS = [{ value: "ready" }, { value: "blocked" }];

/** Kept in the address, so a reload, Back and a shared link keep them. */
const FILTERS = { q: "", show: "" };

/** The address can say anything; what is not a filter shows every item. */
const showOf = (value: string): Show =>
	value === "ready" || value === "blocked" ? value : "";

const showName = (show: string) =>
	show === "ready" ? "Can be picked" : "Blocked";

/** Rows shown at first, and added by "Show more". */
const PAGE = 40;

const isShown = (entry: SupplyDropPoolEntry, show: Show) =>
	show === "" || (show === "blocked") === (entry.blocked !== null);

/** What the filter looks through, the type included. */
const searchText = (entry: SupplyDropPoolEntry) =>
	itemSearchText(entry, entry.type, itemTypeName(entry.type));

/** The items the daily drop picks from: filter, weights, add and remove. */
export function PoolEditor({ view }: { view: SupplyDropAdmin }) {
	const [filters, setFilters, memory] = useUrlFilters(FILTERS, IN_PLACE);
	const [query, setQuery] = useSearchText(filters.q, (q) => setFilters({ q }));
	const show = showOf(filters.show);
	const [limit, setLimit] = useState(PAGE);
	const [adding, setAdding] = useState(false);
	const found = itemSearchMatcher(query);
	const rows = view.pool.filter(
		(entry) => isShown(entry, show) && found(searchText(entry))
	);
	const full = view.pool.length >= SUPPLY_DROP_LIMITS.pool;
	const rarities = view.settings.rarities as Record<
		string,
		{ weight: number } | undefined
	>;
	return (
		<section className="space-y-4 rounded-xl bg-card p-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h3 className="font-semibold text-base">Drop pool</h3>
					<p className="text-muted-foreground text-sm">
						{formatNumber(view.pool.length)} of{" "}
						{formatNumber(SUPPLY_DROP_LIMITS.pool)} items. An item is not picked
						again within 7 days of its last drop.
					</p>
				</div>
				<Button onClick={() => setAdding(true)}>Add items</Button>
			</div>
			<ListBar
				action={
					<ListReset
						changed={memory.changed}
						onReset={() => {
							memory.reset();
							setLimit(PAGE);
						}}
					/>
				}
				filters={[
					{
						anyLabel: "All items",
						display: showName,
						facets: SHOWS,
						label: "Show",
						onChange: (next) => {
							setFilters({ show: next });
							setLimit(PAGE);
						},
						value: show,
					},
				]}
				onClear={() => {
					setFilters({ show: "" });
					setLimit(PAGE);
				}}
				search={{
					label: "Search the drop pool",
					onChange: (next) => {
						setQuery(next);
						setLimit(PAGE);
					},
					placeholder: "Name, rarity or type",
					value: query,
				}}
				shown={rows.length}
			/>
			{rows.length === 0 ? (
				<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
					{view.pool.length === 0
						? "The pool is empty, so no drop can be picked. Add items to start."
						: "No pool item matches."}
				</p>
			) : (
				<ul className="space-y-1.5">
					{rows.slice(0, limit).map((entry) => (
						<PoolRow
							entry={entry}
							key={`${entry.id}-${entry.weight}`}
							rarityWeight={rarities[entry.quality]?.weight ?? null}
							today={view.today}
						/>
					))}
				</ul>
			)}
			{rows.length > limit ? (
				<div className="flex justify-center">
					<Button
						onClick={() => setLimit(limit + PAGE)}
						size="sm"
						variant="outline"
					>
						Show more ({formatNumber(rows.length - limit)} left)
					</Button>
				</div>
			) : null}
			{adding ? (
				<PoolAddDialog full={full} onClose={() => setAdding(false)} />
			) : null}
		</section>
	);
}
