"use client";

// Browse: every public loadout as a card with its dressed merc, newest or
// most saved first, for one class or all nine. The order and the class live
// in the address, so a filtered wall can be shared.

import type { BrowseSort } from "@hype/contracts/tf2-creations/index";
import { isTfClass, type TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";
import {
	RememberedList,
	RememberedReset,
} from "@/components/site/remembered-list";
import { Choice } from "@/components/tf2/choice";
import { useMe } from "@/hooks/use-me";
import { CLASS_CHOICE } from "../class-picker";
import { CLASSES, classTitle } from "../classes";
import { LoadoutCard } from "./loadout-card";
import { LoadoutGrid, NoLoadouts } from "./loadout-grid";
import { pageItems, useBrowseLoadouts, useSavedSlugs } from "./loadout-queries";
import { BROWSE_HREF } from "./loadout-views";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("@/components/site/filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

const SORTS: readonly { id: BrowseSort; name: string }[] = [
	{ id: "new", name: "New" },
	{ id: "saves", name: "Most saved" },
];

/** A class of the filter: as wide as its name on a phone, a column from
 * tablet up. */
const CLASS_PILL = cn(CLASS_CHOICE, "px-3 sm:px-1");

/** A path with its query, without a bare `?`. */
const withQuery = (path: string, query: { toString: () => string }) => {
	const text = query.toString();
	return text ? `${path}?${text}` : path;
};

/** Rewrites one key of the address in place; an empty value drops it. */
function writeParam(key: string, value: string) {
	const query = new URLSearchParams(window.location.search);
	if (value) {
		query.set(key, value);
	} else {
		query.delete(key);
	}
	window.history.replaceState(
		null,
		"",
		withQuery(window.location.pathname, query)
	);
}

/** The class filter: a row of ten columns from tablet up, wrapping pills in the phone's sheet. */
function ClassChoices({
	cls,
	className,
}: {
	cls: TfClass | null;
	className: string;
}) {
	return (
		<fieldset aria-label="Class" className={cn("min-w-0 gap-1.5", className)}>
			<Choice
				className={CLASS_PILL}
				on={cls === null}
				onClick={() => writeParam("cls", "")}
			>
				All
			</Choice>
			{CLASSES.map((entry) => (
				<Choice
					className={CLASS_PILL}
					key={entry.id}
					on={entry.id === cls}
					onClick={() => writeParam("cls", entry.id)}
				>
					{entry.name}
				</Choice>
			))}
		</fieldset>
	);
}

/** The order, and the class: in place from tablet up, behind Filters on a phone. */
function Filters({ cls, sort }: { cls: TfClass | null; sort: BrowseSort }) {
	const [sheetOpen, setSheetOpen] = useState(false);
	const sheetMounted = useOpenedOnce(sheetOpen);
	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-center gap-1.5">
				<fieldset aria-label="Order" className="flex min-w-0 gap-1.5">
					{SORTS.map((entry) => (
						<Choice
							className="h-9 px-3.5 font-medium text-sm"
							key={entry.id}
							on={entry.id === sort}
							onClick={() =>
								writeParam("sort", entry.id === "new" ? "" : entry.id)
							}
						>
							{entry.name}
						</Choice>
					))}
				</fieldset>
				<RememberedReset />
				<FiltersButton
					active={cls ? 1 : 0}
					className="ml-auto sm:hidden"
					onClick={() => setSheetOpen(true)}
				/>
			</div>
			<ClassChoices className="hidden sm:grid sm:grid-cols-10" cls={cls} />
			{sheetMounted ? (
				<FilterSheet
					canClear={cls !== null}
					onClear={() => writeParam("cls", "")}
					onOpenChange={setSheetOpen}
					open={sheetOpen}
					showLabel="Show loadouts"
				>
					<ClassChoices className="flex flex-wrap pb-2" cls={cls} />
				</FilterSheet>
			) : null}
		</div>
	);
}

export function LoadoutBrowse() {
	const { data: me } = useMe();
	const params = useSearchParams();
	const sort: BrowseSort = params.get("sort") === "saves" ? "saves" : "new";
	const picked = params.get("cls") ?? "";
	const cls = isTfClass(picked) ? picked : null;
	const query = useBrowseLoadouts({ cls, sort });
	const savedSlugs = useSavedSlugs(Boolean(me));
	const rows = pageItems(query.data);
	const backTo = withQuery(BROWSE_HREF, params);

	return (
		<RememberedList choices="sort cls" className="block" name="loadouts">
			<div className="space-y-4">
				<Filters cls={cls} sort={sort} />
				<LoadoutGrid
					card={(row) => (
						<LoadoutCard
							backTo={backTo}
							row={row}
							saved={savedSlugs.has(row.slug)}
							viewerId={me?.user.id}
						/>
					)}
					empty={
						<NoLoadouts
							title={
								cls ? `No ${classTitle(cls)} loadouts yet` : "No loadouts yet"
							}
						/>
					}
					errorTitle="Couldn't load the loadouts"
					query={query}
					rows={rows}
				/>
			</div>
		</RememberedList>
	);
}
