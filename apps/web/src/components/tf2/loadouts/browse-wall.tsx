"use client";

// The public loadouts as cards: the Browse page has them, and so does the
// sheet of the loadout page. The order is theirs to keep.

import type { BrowseSort } from "@hype/contracts/tf2-creations/index";
import type { TfClass } from "@hype/tf-stage";
import type { ReactNode } from "react";

import { Choice } from "@/components/tf2/choice";
import { useMe } from "@/hooks/use-me";

import { LoadoutCard } from "./loadout-card";
import { LoadoutGrid } from "./loadout-grid";
import {
	type LoadoutSummary,
	pageItems,
	useBrowseLoadouts,
	useSavedSlugs,
} from "./loadout-queries";

const SORTS: readonly { id: BrowseSort; name: string }[] = [
	{ id: "new", name: "New" },
	{ id: "saves", name: "Most saved" },
];

export const sortOf = (value: string | null): BrowseSort =>
	value === "saves" ? "saves" : "new";

export function SortChoices({
	onSort,
	sort,
}: {
	onSort: (sort: BrowseSort) => void;
	sort: BrowseSort;
}) {
	return (
		<fieldset aria-label="Order" className="flex min-w-0 gap-1.5">
			{SORTS.map((entry) => (
				<Choice
					className="h-9 px-3.5 font-medium text-sm"
					key={entry.id}
					on={entry.id === sort}
					onClick={() => onSort(entry.id)}
				>
					{entry.name}
				</Choice>
			))}
		</fieldset>
	);
}

export function BrowseWall({
	backTo,
	cls,
	empty,
	sort,
	wearFor,
}: {
	/** Where Steam sign-in returns to. */
	backTo: string;
	/** Null shows every class. */
	cls: TfClass | null;
	empty: ReactNode;
	sort: BrowseSort;
	/** The button that puts a loadout on, where the page has a class to dress. */
	wearFor?: (row: LoadoutSummary) => ReactNode;
}) {
	const { data: me } = useMe();
	const query = useBrowseLoadouts({ cls, sort });
	const savedSlugs = useSavedSlugs(Boolean(me));
	return (
		<LoadoutGrid
			card={(row) => (
				<LoadoutCard
					backTo={backTo}
					row={row}
					saved={savedSlugs.has(row.slug)}
					viewerId={me?.user.id}
					wear={wearFor?.(row)}
				/>
			)}
			empty={empty}
			errorTitle="Couldn't load the loadouts"
			query={query}
			rows={pageItems(query.data)}
		/>
	);
}
