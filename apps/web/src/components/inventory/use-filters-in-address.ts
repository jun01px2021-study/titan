"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import {
	filtersFromParams,
	type GridFilters,
	withFilters,
} from "./category-url";

/**
 * Writes the search, the sort and the filters into the address, so Back from
 * an item's history page (or a reload) shows the same items again (#1473).
 */
export function useFiltersInAddress({
	book,
	broken,
	fresh,
	gender,
	item,
	map,
	order,
	quality,
	search,
	shiny,
	tradable,
	unusual,
}: GridFilters) {
	const pathname = usePathname();
	// Following a link to another mode drops them from the address: put back.
	const params = useSearchParams().toString();
	useEffect(() => {
		const written = filtersFromParams(new URLSearchParams(params));
		// The address itself: `show` may just have been taken out of it (#1778).
		const now = window.location.search;
		const query = withFilters(now, {
			book,
			broken,
			fresh,
			gender,
			item,
			map,
			order,
			quality,
			search,
			shiny,
			tradable,
			unusual,
		});
		if (
			window.location.pathname === pathname &&
			query !== withFilters(now, written)
		) {
			window.history.replaceState(null, "", `${pathname}${query}`);
		}
	}, [
		book,
		broken,
		fresh,
		gender,
		item,
		map,
		order,
		params,
		pathname,
		quality,
		search,
		shiny,
		tradable,
		unusual,
	]);
}
