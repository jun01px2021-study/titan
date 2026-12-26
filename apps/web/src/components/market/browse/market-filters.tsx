"use client";

import { typeFilterName } from "@hype/contracts/item-type-filter";
import { qualityColor } from "@hype/contracts/items";
import type { BrowsePage } from "@hype/contracts/market-browse";
import {
	BROWSE_MODES,
	BROWSE_SORTS,
	type BrowseMode,
	type BrowseSort,
} from "@hype/contracts/market-browse-limits";
import { PET_GENDER_LABELS, type PetGender } from "@hype/contracts/pets/gender";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useId, useState } from "react";
import { FilterField } from "@/components/items/picker/facet-select";
import { ListBar } from "@/components/items/picker/list-bar";
import { useT } from "@/i18n/provider";
import type { Translate } from "@/i18n/translate";
import { isSubmitEnter } from "@/lib/keys";

import {
	type MarketFilters,
	MODE_LABELS,
	priceCents,
	SORT_LABELS,
} from "./filters";

const ANY_MODE: BrowseMode = "any";

/** "Any" is the menu's own first choice. */
const MODE_FACETS = BROWSE_MODES.filter((mode) => mode !== ANY_MODE).map(
	(value) => ({ value })
);

const modeName = (mode: string): string =>
	MODE_LABELS[mode as BrowseMode] ?? mode;

/** The sort orders in the viewer's language. */
const sortLabels = (t: Translate) =>
	Object.fromEntries(
		BROWSE_SORTS.map((sort) => [sort, t(SORT_LABELS[sort])])
	) as Record<BrowseSort, string>;

/**
 * One end of the price range, in dollars. It is applied when the field is
 * left or Enter is pressed, not on every key; text that is not an amount
 * stays in the field, marked, and is not applied.
 */
function PriceField({
	id,
	label,
	value,
	onCommit,
}: {
	id: string;
	label: string;
	value: string;
	onCommit: (value: string) => void;
}) {
	const [text, setText] = useState(value);
	// The filter changed from outside (Back, "Clear filters"): follow it.
	const [seen, setSeen] = useState(value);
	if (seen !== value) {
		setSeen(value);
		setText(value);
	}
	const invalid = text.trim() !== "" && priceCents(text) === undefined;
	const commit = () => {
		const next = text.trim();
		if (!invalid && next !== value) {
			onCommit(next);
		}
	};
	return (
		<Input
			aria-invalid={invalid || undefined}
			aria-label={label}
			className="w-full"
			id={id}
			inputMode="decimal"
			onBlur={commit}
			onChange={(event) => setText(event.target.value)}
			onKeyDown={(event) => {
				if (isSubmitEnter(event)) {
					commit();
				}
			}}
			placeholder={label}
			value={text}
		/>
	);
}

/** From and to, in dollars. */
function PriceRange({
	filters,
	inDrawer,
	onChange,
}: {
	filters: MarketFilters;
	inDrawer: boolean;
	onChange: (patch: Partial<MarketFilters>) => void;
}) {
	const t = useT();
	const id = useId();
	return (
		<FilterField label={t("Lowest price, $")} show={inDrawer}>
			<div className={cn("flex items-center gap-1.5", !inDrawer && "w-52")}>
				<PriceField
					id={`${id}-min`}
					label={t("From, $")}
					onCommit={(min) => onChange({ min })}
					value={filters.min}
				/>
				<span aria-hidden="true" className="text-muted-foreground text-xs">
					{t("to")}
				</span>
				<PriceField
					id={`${id}-max`}
					label={t("To, $")}
					onCommit={(max) => onChange({ max })}
					value={filters.max}
				/>
			</div>
		</FilterField>
	);
}

/**
 * The shared bar over the market's grid (the search is at the top of the
 * page). Each change is applied at once and written to the page link by the
 * caller. "I can afford" and "I can trade for it" need a signed-in viewer.
 */
export function MarketBar({
	action,
	facets,
	filters,
	onChange,
	onClear,
	shown,
	signedIn,
}: {
	action?: ReactNode;
	/** Types and qualities on the market now; undefined while the list loads. */
	facets: BrowsePage["facets"] | undefined;
	filters: MarketFilters;
	/** A filter changed. The caller goes back to page 1. */
	onChange: (patch: Partial<MarketFilters>) => void;
	onClear: () => void;
	/** Items that match now; undefined while the answer is on the way. */
	shown: number | undefined;
	signedIn: boolean;
}) {
	const t = useT();
	return (
		<ListBar
			action={action}
			extra={(inDrawer) => (
				<PriceRange filters={filters} inDrawer={inDrawer} onChange={onChange} />
			)}
			extraOn={filters.min || filters.max ? 1 : 0}
			filters={[
				{
					anyLabel: t("All types"),
					display: typeFilterName,
					facets: facets?.types ?? [],
					label: t("Type"),
					onChange: (type) => onChange({ type }),
					value: filters.type,
				},
				{
					anyLabel: t("All rarities"),
					colorOf: qualityColor,
					facets: facets?.qualities ?? [],
					label: t("Rarity"),
					onChange: (quality) => onChange({ quality }),
					value: filters.quality,
				},
				...(facets?.genders || filters.gender
					? [
							{
								anyLabel: t("Any gender"),
								display: (value: string) =>
									t(PET_GENDER_LABELS[value as PetGender].word),
								facets: facets?.genders ?? [],
								label: t("Pet gender"),
								onChange: (gender: string) =>
									onChange({ gender: gender as MarketFilters["gender"] }),
								value: filters.gender,
							},
						]
					: []),
				{
					anyLabel: t("Credits or items"),
					display: (mode) => t(modeName(mode)),
					facets: MODE_FACETS,
					label: t("Sold for"),
					onChange: (mode) =>
						onChange({ mode: (mode || ANY_MODE) as BrowseMode }),
					value: filters.mode === ANY_MODE ? "" : filters.mode,
				},
			]}
			onClear={onClear}
			pills={[
				{
					label: t("Shiny only"),
					on: filters.shiny,
					onChange: (shiny) => onChange({ shiny }),
				},
				...(signedIn
					? [
							{
								label: t("I can afford"),
								on: filters.afford,
								onChange: (afford: boolean) => onChange({ afford }),
							},
							{
								label: t("I can trade for it"),
								on: filters.tradable,
								onChange: (tradable: boolean) => onChange({ tradable }),
							},
						]
					: []),
			]}
			shown={shown}
			sort={{
				labels: sortLabels(t),
				onChange: (sort) => onChange({ sort: sort as BrowseSort }),
				options: BROWSE_SORTS,
				value: filters.sort,
			}}
		/>
	);
}
