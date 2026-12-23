"use client";

import { itemSearchMatcher, itemSearchText } from "@hype/contracts/item-search";
import { itemTypeName } from "@hype/contracts/item-type-names";
import {
	SUPPLY_DROP_LIMITS,
	type SupplyDropAdmin,
	type SupplyDropPoolEntry,
} from "@hype/contracts/supply-drop";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useId, useState } from "react";
import { formatNumber } from "@/lib/format";

import { PoolAddDialog } from "./pool-add-dialog";
import { PoolRow } from "./pool-row";

type Show = "all" | "ready" | "blocked";

const SHOWS: { label: string; value: Show }[] = [
	{ label: "All", value: "all" },
	{ label: "Can be picked", value: "ready" },
	{ label: "Blocked", value: "blocked" },
];

/** Rows shown at first, and added by "Show more". */
const PAGE = 40;

const isShown = (entry: SupplyDropPoolEntry, show: Show) =>
	show === "all" || (show === "blocked") === (entry.blocked !== null);

/** What the filter looks through, the type included. */
const searchText = (entry: SupplyDropPoolEntry) =>
	itemSearchText(entry, entry.type, itemTypeName(entry.type));

/** The items the daily drop picks from: filter, weights, add and remove. */
export function PoolEditor({ view }: { view: SupplyDropAdmin }) {
	const filterId = useId();
	const [query, setQuery] = useState("");
	const [show, setShow] = useState<Show>("all");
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
			<div className="flex flex-wrap items-end justify-between gap-3">
				<fieldset className="flex flex-wrap gap-1.5">
					<legend className="sr-only">Show pool items</legend>
					{SHOWS.map((s) => (
						<Button
							aria-pressed={show === s.value}
							key={s.value}
							onClick={() => {
								setShow(s.value);
								setLimit(PAGE);
							}}
							size="sm"
							variant={show === s.value ? "default" : "outline"}
						>
							{s.label}
						</Button>
					))}
				</fieldset>
				<div className="w-full space-y-1 sm:w-72">
					<Label htmlFor={filterId}>Filter</Label>
					<Input
						autoComplete="off"
						id={filterId}
						onChange={(e) => {
							setQuery(e.target.value);
							setLimit(PAGE);
						}}
						placeholder="Name, rarity or type"
						value={query}
					/>
				</div>
			</div>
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
