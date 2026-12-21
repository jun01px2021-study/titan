"use client";

import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";

import { Pager } from "@/components/core/pager";
import { countLabel } from "@/lib/format";

import { CatalogError, CatalogNoResults } from "./catalog-states";
import { CatalogTile } from "./catalog-tile";
import { type CatalogNavigate, CatalogToolbar } from "./catalog-toolbar";
import type { CatalogPageData } from "./load-catalog";
import {
	type CatalogListState,
	catalogListHref,
	DEFAULT_LIST_STATE,
	isFiltered,
} from "./url-state";

/** Tiles in the first rows load their pictures eagerly. */
const PRIORITY_TILES = 8;

/**
 * /items: search, sort and filters over a grid of every item definition,
 * paged. Draws only what the server sent for the URL state; every change is
 * a navigation (kept in the URL, so Back and Forward work), during which
 * the old grid stays, dimmed.
 */
export function CatalogBrowser({
	data,
	state,
}: {
	data: CatalogPageData;
	state: CatalogListState;
}) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();

	const navigate = useCallback<CatalogNavigate>(
		(patch, { replace = false } = {}) => {
			const href = catalogListHref(state, patch) as Route;
			startTransition(() => {
				if (replace) {
					router.replace(href, { scroll: false });
				} else {
					// A new page of results starts at the top of the grid.
					router.push(href, { scroll: "page" in patch });
				}
			});
		},
		[router, state]
	);

	if (!data.ok) {
		return (
			<CatalogError
				message={data.message}
				onRetry={() => startTransition(() => router.refresh())}
				retrying={pending}
			/>
		);
	}

	const { page } = data;
	const filtered = isFiltered(state);
	return (
		<div className="space-y-6">
			<CatalogToolbar
				facets={page.facets}
				navigate={navigate}
				state={state}
				total={page.total}
			/>
			<section
				aria-busy={pending}
				aria-labelledby="catalog-results-title"
				className={cn(
					"space-y-4 transition-opacity motion-reduce:transition-none",
					pending && "opacity-60"
				)}
			>
				<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
					<h2
						className="font-display font-extrabold text-lg uppercase leading-none sm:text-xl"
						id="catalog-results-title"
					>
						{filtered ? "Results" : "All items"}
					</h2>
					<p
						aria-live="polite"
						className="text-muted-foreground text-sm"
						role="status"
					>
						{countLabel(page.total, "item")}
						{page.pages > 1 ? ` · page ${page.page} of ${page.pages}` : ""}
					</p>
				</div>
				{page.items.length === 0 ? (
					<CatalogNoResults
						onClear={() =>
							navigate({ ...DEFAULT_LIST_STATE, sort: state.sort })
						}
						q={state.q}
					/>
				) : (
					<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
						{page.items.map((item, index) => (
							<li className="flex" key={item.id}>
								<CatalogTile
									item={item}
									priority={page.page === 1 && index < PRIORITY_TILES}
								/>
							</li>
						))}
					</ul>
				)}
				{page.pages > 1 ? (
					<Pager
						onPage={(next) => navigate({ page: next })}
						page={page.page}
						pages={page.pages}
					/>
				) : null}
			</section>
		</div>
	);
}
