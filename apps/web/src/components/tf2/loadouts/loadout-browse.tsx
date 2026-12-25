"use client";

// Browse: every public loadout as a card with its dressed merc, newest or
// most saved first, for one class or all nine. The order and the class live
// in the address, so a filtered wall can be shared.

import type { BrowseSort } from "@hype/contracts/tf2-creations/index";
import { isTfClass, type TfClass } from "@hype/tf-stage";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";
import {
	RememberedList,
	RememberedReset,
} from "@/components/site/remembered-list";
import { ClassPicker } from "../class-picker";
import { classTitle } from "../classes";
import { BrowseWall, SortChoices, sortOf } from "./browse-wall";
import { NoLoadouts } from "./loadout-grid";
import { BROWSE_HREF } from "./loadout-views";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("@/components/site/filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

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

/** The class filter: every class, or one of the nine. */
function ClassChoices({
	cls,
	className,
}: {
	cls: TfClass | null;
	className?: string;
}) {
	return (
		<ClassPicker
			at={cls}
			className={className}
			onAll={() => writeParam("cls", "")}
			onPick={(next) => writeParam("cls", next)}
		/>
	);
}

/** The order, and the class: in place from tablet up, behind Filters on a phone. */
function Filters({ cls, sort }: { cls: TfClass | null; sort: BrowseSort }) {
	const [sheetOpen, setSheetOpen] = useState(false);
	const sheetMounted = useOpenedOnce(sheetOpen);
	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-center gap-1.5">
				<SortChoices
					onSort={(next) => writeParam("sort", next === "new" ? "" : next)}
					sort={sort}
				/>
				<RememberedReset />
				<FiltersButton
					active={cls ? 1 : 0}
					className="ml-auto sm:hidden"
					onClick={() => setSheetOpen(true)}
				/>
			</div>
			<ClassChoices className="hidden sm:block" cls={cls} />
			{sheetMounted ? (
				<FilterSheet
					canClear={cls !== null}
					onClear={() => writeParam("cls", "")}
					onOpenChange={setSheetOpen}
					open={sheetOpen}
					showLabel="Show loadouts"
				>
					<ClassChoices className="pb-2" cls={cls} />
				</FilterSheet>
			) : null}
		</div>
	);
}

export function LoadoutBrowse() {
	const params = useSearchParams();
	const sort = sortOf(params.get("sort"));
	const picked = params.get("cls") ?? "";
	const cls = isTfClass(picked) ? picked : null;

	return (
		<RememberedList choices="sort cls" className="block" name="loadouts">
			<div className="space-y-4">
				<Filters cls={cls} sort={sort} />
				<BrowseWall
					backTo={withQuery(BROWSE_HREF, params)}
					cls={cls}
					empty={
						<NoLoadouts
							title={
								cls ? `No ${classTitle(cls)} loadouts yet` : "No loadouts yet"
							}
						/>
					}
					sort={sort}
				/>
			</div>
		</RememberedList>
	);
}
