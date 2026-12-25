import type { MapRows as Rows } from "@hype/contracts/maps";
import { MAP_RATED_MIN, type MapRow } from "@hype/contracts/maps-limits";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";

import {
	FOUR_OR_SIX,
	onFourOrSix,
	SHELF_TILE,
	Shelf,
} from "@/components/site/shelf";

import { recordedLine } from "./filters";
import { MapCard } from "./map-card";
import { type MapListState, rowHref, SORT_LABEL } from "./url-state";

/** One line under a row's title, where the title does not say it all. */
function leadOf(row: MapRow, recorded: Rows["recorded"]): string | undefined {
	if (row === "rating") {
		return `Maps with ${MAP_RATED_MIN} ratings or more.`;
	}
	return row === "alltime" ? recordedLine(recorded) : undefined;
}

/**
 * The rows above the full list, in the shop's layout (titantf/titan#2007).
 * Each has the name and the order of a choice in "Sort by", which its "See
 * all" opens. The server leaves out a row with too few maps.
 */
export function MapRows({
	data,
	eagerCards,
	state,
}: {
	data: Rows;
	/** The first cards of the first row load their pictures at once. */
	eagerCards: number;
	state: MapListState;
}) {
	return data.rows.map(({ items, row }, at) => (
		<Shelf
			columns={FOUR_OR_SIX}
			id={`maps-${row}`}
			key={row}
			lead={leadOf(row, data.recorded)}
			link={{ href: rowHref(state, row) as Route }}
			title={SORT_LABEL[row]}
		>
			{items.map((map, index) => (
				<MapCard
					className={cn(SHELF_TILE, onFourOrSix(index))}
					eager={at === 0 && index < eagerCards}
					key={map.name}
					map={map}
					rank={row === "week" ? index + 1 : undefined}
					sort={row}
				/>
			))}
		</Shelf>
	));
}
