import type { UpdatesFacets } from "@hype/contracts/updates";
import {
	DEFAULT_UPDATES_SORT,
	UPDATE_LABELS,
	UPDATES_SORTS,
	type UpdatesSort,
} from "@hype/contracts/updates-limits";
import { cn } from "@hype/ui/lib/utils";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Num } from "@/components/core/num";
import {
	ClearListFilters,
	ListSort,
	ListToolbar,
} from "@/components/site/list-controls";
import { ListSearch } from "@/components/site/list-search";
import { type HubParams, hubHref } from "./hub-params";
import { kindClass } from "./update-card";
import { YearsRow } from "./years-row";
import "@/updates.css";

/**
 * One link per label that has updates (and "All"), each in its own colour with
 * its count and its own address, so a label is one click and works without
 * script. The chosen one is filled.
 */
export function LabelFilter({
	facets,
	params,
	total,
}: {
	facets: UpdatesFacets;
	params: HubParams;
	/** Updates with any label or none, in the chosen year. */
	total: number;
}) {
	const labels = UPDATE_LABELS.map(({ label, value }) => ({
		count: facets.types.find((t) => t.type === value)?.count ?? 0,
		label,
		value,
	})).filter(({ count, value }) => count > 0 || value === params.type);
	if (labels.length === 0) {
		return null;
	}
	return (
		<nav aria-label="Labels">
			<ul className="flex flex-wrap gap-1.5">
				<li>
					<Link
						aria-current={params.type ? undefined : "page"}
						className="upd-chip upd-chip-all"
						href={hubHref(params, { type: null })}
						scroll={false}
					>
						All
						<span className="upd-chip-count">
							<Num value={total} />
						</span>
					</Link>
				</li>
				{labels.map(({ count, label, value }) => (
					<li key={value}>
						<Link
							aria-current={params.type === value ? "page" : undefined}
							className={cn("upd-chip", kindClass(value))}
							href={hubHref(params, { type: value })}
							scroll={false}
						>
							<span aria-hidden className="upd-chip-dot" />
							{label}
							<span className="upd-chip-count">
								<Num value={count} />
							</span>
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}

/** The share of the busiest year, for the bars behind the rail's rows. */
function shareOf(count: number, max: number) {
	return `${Math.max(6, Math.round((count / max) * 100))}%`;
}

/**
 * The years that have entries, newest first, with their counts: the year
 * filter and the quick jump in one. A tall rail beside the timeline on wide
 * screens, a row of chips that scrolls on a tablet, wrapping chips in the
 * phone's filter sheet. Years with no entries (2021) are not in the facets,
 * so they never show.
 */
export function YearFilter({
	facets,
	params,
	variant,
}: {
	facets: UpdatesFacets;
	params: HubParams;
	variant: "rail" | "row" | "sheet";
}) {
	const { years } = facets;
	if (years.length < 2 && !params.year) {
		return null;
	}
	const max = Math.max(...years.map((y) => y.count), 1);
	const all = {
		href: hubHref(params, { year: null }),
		on: !params.year,
	};
	if (variant !== "rail") {
		const chips = (
			<>
				<li>
					<Link
						aria-current={all.on ? "page" : undefined}
						className="upd-chip upd-chip-all"
						href={all.href}
						scroll={false}
					>
						All years
					</Link>
				</li>
				{years.map((y) => (
					<li key={y.year}>
						<Link
							aria-current={params.year === y.year ? "page" : undefined}
							className="upd-chip upd-chip-all"
							href={hubHref(params, { year: y.year })}
							scroll={false}
						>
							{y.year}
							<span className="upd-chip-count">
								<Num value={y.count} />
							</span>
						</Link>
					</li>
				))}
			</>
		);
		return variant === "row" ? (
			<nav aria-label="Years" className="lg:hidden">
				<YearsRow current={params.year ?? null}>{chips}</YearsRow>
			</nav>
		) : (
			<nav aria-label="Years">
				<ul className="flex flex-wrap gap-1.5">{chips}</ul>
			</nav>
		);
	}
	return (
		<nav aria-label="Years" className="hidden lg:block">
			<p className="px-2.5 pb-2 font-medium text-muted-foreground text-xs">
				Jump to a year
			</p>
			<ul className="space-y-0.5">
				<li>
					<Link
						aria-current={all.on ? "page" : undefined}
						className="upd-rail-link"
						href={all.href}
						scroll={false}
					>
						<span className="font-medium">All years</span>
					</Link>
				</li>
				{years.map((y) => (
					<li key={y.year}>
						<Link
							aria-current={params.year === y.year ? "page" : undefined}
							className="upd-rail-link"
							href={hubHref(params, { year: y.year })}
							scroll={false}
						>
							<span
								aria-hidden
								className="upd-rail-bar"
								style={{ "--share": shareOf(y.count, max) } as CSSProperties}
							/>
							<span className="upd-rail-year">{y.year}</span>
							<span className="text-xs tabular-nums opacity-75">
								<Num value={y.count} />
							</span>
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}

/**
 * Search (server side) and the order, with a way to clear the filters;
 * `filters` is the phone's Filters button.
 */
export function HubToolbar({
	blog,
	filters,
	sort,
}: {
	blog: boolean;
	filters?: ReactNode;
	/** The order of the list; none while a search orders it by relevance. */
	sort?: UpdatesSort;
}) {
	return (
		<ListToolbar
			search={
				<ListSearch
					label={blog ? "Search posts" : "Search updates"}
					placeholder={blog ? "Search posts" : "Search updates, e.g. smissmas"}
				/>
			}
		>
			{filters}
			{sort ? (
				<ListSort
					defaultValue={DEFAULT_UPDATES_SORT}
					options={UPDATES_SORTS}
					value={sort}
				/>
			) : null}
			<ClearListFilters params={["year"]} />
		</ListToolbar>
	);
}
