"use client";

import { typeFilterName } from "@hype/contracts/item-type-filter";

import { rewardColour } from "@/components/xmas/gift-3d/reward-colour";

import { ListBar, type ListFilter } from "./list-bar";
import { type PickerItem, type PickerSort, SORT_LABELS } from "./model";
import type { ItemPickerState } from "./use-item-picker";

/**
 * The shared bar (`ListBar`) for an item picker: search, sort, rarity, and
 * type and class when the data has them. Popular is the default sort (#1366).
 */
export function PickerToolbar<T extends PickerItem>({
	picker,
	className,
}: {
	picker: ItemPickerState<T>;
	className?: string;
}) {
	const { offer, query, set } = picker;
	const { classes, qualities, types } = offer.facets;
	const filters: ListFilter[] = [
		{
			anyLabel: "All rarities",
			// Knows TF2's qualities as well: a Steam backpack has those.
			colorOf: rewardColour,
			facets: qualities,
			label: "Rarity",
			onChange: (quality) => set({ quality }),
			value: query.quality,
		},
	];
	if (types.length > 0) {
		filters.push({
			anyLabel: "All types",
			display: typeFilterName,
			facets: types,
			label: "Type",
			onChange: (type) => set({ type }),
			value: query.type,
		});
	}
	if (classes.length > 0) {
		filters.push({
			anyLabel: "All classes",
			facets: classes,
			label: "Class",
			onChange: (cls) => set({ cls }),
			value: query.cls,
		});
	}
	return (
		<ListBar
			className={className}
			filters={filters}
			onClear={() => set({ cls: "", quality: "", type: "" })}
			search={{
				onChange: (search) => set({ search }),
				placeholder: "Search name or type",
				value: query.search,
			}}
			shown={picker.results.length}
			sort={{
				labels: SORT_LABELS,
				onChange: (sort) => set({ sort: sort as PickerSort }),
				options: offer.sorts,
				value: query.sort,
			}}
		/>
	);
}
