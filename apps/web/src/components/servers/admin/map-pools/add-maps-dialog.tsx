"use client";

import {
	type MapPoolCatalog,
	missionsOf,
	POOL_MAP_FLAG_LABELS,
	type PoolMap,
	parseRotation,
	poolMapFlags,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useId, useMemo, useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";
import { countLabel } from "@/lib/format";

import { addEntries, mapsToAdd } from "./pool-draft";
import { RotationField } from "./rotation-field";

/** Rows drawn at once; a search finds the rest. */
const SHOWN = 80;

/** Map names with a tick box each. */
export function PickList({
	empty,
	label,
	names,
	picked,
	catalog,
	onPick,
}: {
	/** Shown when there is no name. */
	empty: string;
	label: string;
	names: readonly string[];
	picked: ReadonlySet<string>;
	catalog: MapPoolCatalog;
	onPick: (map: string, on: boolean) => void;
}) {
	const id = useId();
	return (
		<ul
			aria-label={label}
			className="max-h-[min(16rem,28dvh)] overflow-y-auto overscroll-contain rounded-lg bg-tint p-1"
		>
			{names.slice(0, SHOWN).map((map) => {
				const missions = missionsOf(catalog, map).length;
				return (
					<li key={map}>
						<label
							className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 hover:bg-tint-strong md:min-h-9"
							htmlFor={`${id}-${map}`}
						>
							<Checkbox
								checked={picked.has(map)}
								id={`${id}-${map}`}
								onCheckedChange={(on) => onPick(map, on)}
							/>
							<span className="min-w-0 flex-1 break-all text-sm">{map}</span>
							{poolMapFlags(catalog, map).map((flag) => (
								<span className="shrink-0 text-warning text-xs" key={flag}>
									{POOL_MAP_FLAG_LABELS[flag]}
								</span>
							))}
							{missions > 0 ? (
								<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
									{countLabel(missions, "mission")}
								</span>
							) : null}
						</label>
					</li>
				);
			})}
			{names.length > SHOWN ? (
				<li className="px-3 py-2 text-muted-foreground text-sm">
					{countLabel(names.length - SHOWN, "more map")}. Search to find them.
				</li>
			) : null}
			{names.length === 0 ? (
				<li className="px-3 py-4 text-center text-muted-foreground text-sm">
					{empty}
				</li>
			) : null}
		</ul>
	);
}

/**
 * Add maps to the end of the pool, or of one of its categories: tick known
 * ones, or type or paste names.
 */
export function AddMapsDialog({
	maps: all,
	catalog,
	group,
	open,
	onOpenChange,
	onAdd,
}: {
	/** The maps of the pool. */
	maps: readonly PoolMap[];
	/** Multi-Mod: the category every map goes to. */
	group?: string;
	catalog: MapPoolCatalog;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onAdd: (entries: { group: string; map: string }[]) => void;
}) {
	const [search, setSearch] = useState("");
	const [text, setText] = useState("");
	const [picked, setPicked] = useState<readonly string[]>([]);
	const maps = useMemo(
		() =>
			group === undefined ? all : all.filter((entry) => entry.group === group),
		[all, group]
	);
	const known = useMemo(() => mapsToAdd(catalog, maps), [catalog, maps]);
	const parsed = useMemo(() => parseRotation(text), [text]);
	const query = search.trim().toLowerCase();
	const found = query
		? known.filter((map) => map.toLowerCase().includes(query))
		: known;
	const typed =
		group === undefined
			? parsed.entries
			: parsed.maps.map((map) => ({ group, map }));
	const entries = [
		...picked.map((map) => ({ group: group ?? "", map })),
		...typed,
	];
	const count = addEntries(maps, entries).length - maps.length;
	const typedNew = addEntries(maps, typed).length - maps.length;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form
					className="min-w-0 space-y-4"
					noValidate
					onSubmit={(e) => {
						e.preventDefault();
						if (count > 0) {
							onAdd(entries);
							onOpenChange(false);
						}
					}}
				>
					<DialogHeader>
						<DialogTitle className="break-words pr-8">
							{group === undefined ? "Add maps" : `Add maps to ${group}`}
						</DialogTitle>
						<DialogDescription>
							{group === undefined
								? "They go to the end of the pool, with every mission on."
								: "They go to the end of the category."}
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<SearchField
							label="Search maps"
							onChange={setSearch}
							placeholder="Search maps"
							value={search}
						/>
						<PickList
							catalog={catalog}
							empty="No map found. Type its name below."
							label="Maps to add"
							names={found}
							onPick={(map, on) =>
								setPicked((old) =>
									on ? [...old, map] : old.filter((name) => name !== map)
								)
							}
							picked={new Set(picked)}
						/>
					</div>
					<RotationField
						hint="For a map that is not in the list, or a whole rotation file."
						id="pool-add-text"
						known={typed.length - typedNew}
						label="Or type map names, one per line"
						onChange={setText}
						parsed={parsed}
						value={text}
					/>
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button disabled={count === 0} type="submit">
							{count > 0 ? `Add ${countLabel(count, "map")}` : "Add maps"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
