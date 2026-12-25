"use client";

import { NOTABLE_MIN_QUALITY } from "@hype/contracts/item-history-limits";

import { ListBar, ListLine } from "@/components/items/picker/list-bar";
import { RememberedReset } from "@/components/site/remembered-list";
import { normalizeQuality, qualityColor } from "@/lib/items";

import { type DropFilters, HOW_CHIPS, QUALITY_OPTIONS } from "./drop-text";

const KIND_NAMES: Readonly<Record<string, string>> = Object.fromEntries(
	HOW_CHIPS.map(({ label, value }) => [value ?? "", label])
);
const KINDS = HOW_CHIPS.flatMap(({ value }) => (value ? [{ value }] : []));

const [LOWEST_QUALITY] = QUALITY_OPTIONS;
const QUALITIES = QUALITY_OPTIONS.map((value) => ({ value }));
const qualityName = (quality: string) =>
	quality === LOWEST_QUALITY ? "Everything" : `${quality} and better`;
const dotColor = (quality: string) =>
	quality === LOWEST_QUALITY ? null : qualityColor(quality);

/**
 * The shared bar (#1771) over the list: the kind of drop (gifts, giveaway
 * prizes and staff grants are "Gifts"), and the lowest rarity to show.
 * Without a rarity the feed lists notable rows only. The page keeps the state
 * in the URL (`/drops?how=unbox&quality=Rare`), so a view can be shared.
 */
export function DropsFilters({
	filters,
	onFilters,
}: {
	filters: DropFilters;
	onFilters: (next: DropFilters) => void;
}) {
	return (
		<div className="space-y-2">
			<ListBar
				filters={[
					{
						anyLabel: "All kinds",
						display: (kind) => KIND_NAMES[kind] ?? kind,
						facets: KINDS,
						label: "Kind of drop",
						onChange: (kind) =>
							onFilters({
								...filters,
								how:
									HOW_CHIPS.find(({ value }) => value === kind)?.value ?? null,
							}),
						value: filters.how ?? "",
					},
					{
						anyLabel: "Notable finds",
						colorOf: dotColor,
						display: qualityName,
						facets: QUALITIES,
						label: "Rarity",
						onChange: (quality) =>
							onFilters({ ...filters, quality: normalizeQuality(quality) }),
						value: filters.quality ?? "",
					},
				]}
				noun="drops"
				onClear={() => onFilters({ how: null, quality: null })}
			/>
			<ListLine
				action={<RememberedReset />}
				status={
					filters.quality
						? `Showing ${qualityName(filters.quality).toLowerCase()}`
						: `Showing ${NOTABLE_MIN_QUALITY} and better, and every unbox and gift`
				}
			/>
		</div>
	);
}
