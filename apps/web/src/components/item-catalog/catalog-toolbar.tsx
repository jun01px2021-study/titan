"use client";

import {
	CATALOG_ORDERS,
	CATALOG_SOURCES,
	CATALOG_STATUS_LABEL,
	type CatalogOrder,
	type CatalogSource,
	type CatalogStatusFilter,
	type CatalogTradable,
} from "@hype/contracts/item-catalog";
import type { CatalogFacets } from "@hype/contracts/item-catalog-schemas";
import { typeFilterName } from "@hype/contracts/item-type-filter";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@hype/ui/components/input-group";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import { SearchIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { PhoneFilters } from "@/components/site/phone-filters";
import { RememberedReset } from "@/components/site/remembered-list";
import { countLabel } from "@/lib/format";
import { normalizeQuality } from "@/lib/items";

import {
	activeFilters,
	type CatalogListState,
	DEFAULT_LIST_STATE,
	SEARCH_MAX,
} from "./url-state";

/** How the toolbar asks for a new URL state. */
export type CatalogNavigate = (
	patch: Partial<CatalogListState>,
	options?: { replace?: boolean }
) => void;

const SEARCH_DELAY_MS = 350;
/** The "any" choice of a filter menu (a menu value cannot be empty). */
const ANY = "any";

/**
 * Search box: the list follows as you type (after a short pause) and on
 * Enter. Takes the URL's text when it changes from outside (Clear, Back).
 */
function SearchBox({ q, navigate }: { q: string; navigate: CatalogNavigate }) {
	const [text, setText] = useState(q);
	const sent = useRef(q);

	useEffect(() => {
		if (q !== sent.current) {
			sent.current = q;
			setText(q);
		}
	}, [q]);

	useEffect(() => {
		const next = text.trim();
		if (next === sent.current) {
			return;
		}
		const timer = setTimeout(() => {
			sent.current = next;
			navigate({ q: next }, { replace: true });
		}, SEARCH_DELAY_MS);
		return () => clearTimeout(timer);
	}, [text, navigate]);

	const submit = (value: string) => {
		const next = value.trim();
		sent.current = next;
		navigate({ q: next }, { replace: true });
	};

	return (
		<search className="min-w-0 flex-1 sm:max-w-md">
			<form
				onSubmit={(event) => {
					event.preventDefault();
					submit(text);
				}}
			>
				<label className="sr-only" htmlFor="item-search">
					Search items
				</label>
				<InputGroup className="h-9">
					<InputGroupAddon>
						<SearchIcon aria-hidden="true" />
					</InputGroupAddon>
					<InputGroupInput
						autoComplete="off"
						enterKeyHint="search"
						id="item-search"
						maxLength={SEARCH_MAX}
						onChange={(event) => setText(event.target.value)}
						placeholder="Search by name, type or rarity"
						spellCheck={false}
						value={text}
					/>
					{text ? (
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								aria-label="Clear search"
								onClick={() => {
									setText("");
									submit("");
								}}
								size="icon-xs"
							>
								<XIcon />
							</InputGroupButton>
						</InputGroupAddon>
					) : null}
				</InputGroup>
			</form>
		</search>
	);
}

interface Option {
	label: string;
	value: string;
}

/** The facet's values, keeping the picked one even if no item has it now. */
function withPicked(values: readonly string[], picked: string): string[] {
	return picked && !values.includes(picked) ? [picked, ...values] : [...values];
}

/** One labelled filter menu; "" (any) is the first choice. */
function FilterSelect({
	id,
	label,
	anyLabel,
	options,
	value,
	onChange,
	stack,
}: {
	id: string;
	label: string;
	anyLabel: string;
	options: readonly Option[];
	value: string;
	onChange: (value: string) => void;
	stack: boolean;
}) {
	return (
		<div className={cn("flex flex-col gap-1.5", !stack && "min-w-0")}>
			<label className="font-medium text-muted-foreground text-xs" htmlFor={id}>
				{label}
			</label>
			<OptionSelect
				className={cn("h-9", stack ? "w-full" : "w-full lg:w-44")}
				id={id}
				onValueChange={(next) => onChange(next === ANY ? "" : next)}
				options={[{ label: anyLabel, value: ANY }, ...options]}
				value={value || ANY}
			/>
		</div>
	);
}

/** The filters over the grid; `stack` lays them out for the phone sheet. */
function CatalogFilters({
	facets,
	state,
	navigate,
	stack = false,
}: {
	facets: CatalogFacets;
	state: CatalogListState;
	navigate: CatalogNavigate;
	stack?: boolean;
}) {
	const suffix = stack ? "-sheet" : "";
	return (
		<div
			className={cn(
				stack
					? "flex flex-col gap-4"
					: "grid grid-cols-2 gap-3 md:grid-cols-3 lg:flex lg:flex-wrap"
			)}
		>
			<FilterSelect
				anyLabel="Any type"
				id={`item-type${suffix}`}
				label="Type"
				onChange={(type) => navigate({ type })}
				options={withPicked(facets.types, state.type).map((type) => ({
					label: typeFilterName(type),
					value: type,
				}))}
				stack={stack}
				value={state.type}
			/>
			<FilterSelect
				anyLabel="Any rarity"
				id={`item-quality${suffix}`}
				label="Rarity"
				onChange={(quality) => navigate({ quality })}
				options={withPicked(facets.qualities, state.quality).map((quality) => ({
					label: normalizeQuality(quality) ?? quality,
					value: quality,
				}))}
				stack={stack}
				value={state.quality}
			/>
			<FilterSelect
				anyLabel="Any source"
				id={`item-source${suffix}`}
				label="Source"
				onChange={(source) =>
					navigate({ source: source as CatalogSource | "" })
				}
				options={CATALOG_SOURCES.map((s) => ({ label: s.label, value: s.id }))}
				stack={stack}
				value={state.source}
			/>
			<FilterSelect
				anyLabel="Obtainable or not"
				id={`item-status${suffix}`}
				label="Availability"
				onChange={(status) =>
					navigate({ status: status as CatalogStatusFilter })
				}
				options={[
					{ label: CATALOG_STATUS_LABEL.now, value: "now" },
					{ label: CATALOG_STATUS_LABEL.gone, value: "gone" },
				]}
				stack={stack}
				value={state.status}
			/>
			{facets.seasons.length > 0 || state.season ? (
				<FilterSelect
					anyLabel="Any event"
					id={`item-season${suffix}`}
					label="Event"
					onChange={(season) => navigate({ season })}
					options={withPicked(facets.seasons, state.season).map((season) => ({
						label: season,
						value: season,
					}))}
					stack={stack}
					value={state.season}
				/>
			) : null}
			<FilterSelect
				anyLabel="Tradable or not"
				id={`item-tradable${suffix}`}
				label="Trading"
				onChange={(tradable) =>
					navigate({ tradable: tradable as CatalogTradable })
				}
				options={[
					{ label: "Tradable", value: "yes" },
					{ label: "Not tradable", value: "no" },
				]}
				stack={stack}
				value={state.tradable}
			/>
		</div>
	);
}

/**
 * Search and sort in one row, the filters under them on a computer; on a
 * phone the filters open from a Filters button in the shared bottom sheet.
 * Every choice is kept in the address.
 */
export function CatalogToolbar({
	facets,
	state,
	total,
	navigate,
}: {
	facets: CatalogFacets;
	state: CatalogListState;
	total: number;
	navigate: CatalogNavigate;
}) {
	const clearFilters = () =>
		navigate({
			quality: DEFAULT_LIST_STATE.quality,
			season: DEFAULT_LIST_STATE.season,
			source: DEFAULT_LIST_STATE.source,
			status: DEFAULT_LIST_STATE.status,
			tradable: DEFAULT_LIST_STATE.tradable,
			type: DEFAULT_LIST_STATE.type,
		});
	return (
		<div className="space-y-3">
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<SearchBox navigate={navigate} q={state.q} />
				<div className="flex items-center gap-2">
					<PhoneFilters
						active={activeFilters(state)}
						onClear={clearFilters}
						showLabel={`Show ${countLabel(total, "item")}`}
					>
						<CatalogFilters
							facets={facets}
							navigate={navigate}
							stack
							state={state}
						/>
					</PhoneFilters>
					<label
						className="sr-only shrink-0 text-muted-foreground text-sm sm:not-sr-only"
						htmlFor="item-sort"
					>
						Sort by
					</label>
					<OptionSelect
						className="h-9 w-full min-w-0 flex-1 sm:w-48 sm:flex-none"
						id="item-sort"
						onValueChange={(sort) => navigate({ sort: sort as CatalogOrder })}
						options={CATALOG_ORDERS}
						value={state.sort}
					/>
					<RememberedReset />
				</div>
			</div>
			<div className="hidden md:block">
				<CatalogFilters facets={facets} navigate={navigate} state={state} />
			</div>
		</div>
	);
}
