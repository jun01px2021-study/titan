import type { MissionRunList } from "@hype/contracts/mission-runs";

import { prettyMap } from "@/components/servers/rotation-model";
import {
	ClearListFilters,
	ListFilter,
	ListToolbar,
} from "@/components/site/list-controls";
import { ListFilters } from "@/components/site/list-filters";
import { ListSearch } from "@/components/site/list-search";

import {
	CLASS_OPTIONS,
	type MissionRunsView,
	MODE_OPTIONS,
	missionRunsHref,
	TIER_OPTIONS,
} from "./mission-runs";
import { LinkSwitch } from "./mission-select";

/** What the filters set in the address; the search box has `q`. */
const RUN_FILTERS = ["map", "tier", "mode", "server", "class"] as const;

/** A choice of the address that the lists do not have stays to be seen. */
const withPicked = (
	options: { label: string; value: string }[],
	picked: string,
	label: string
) =>
	picked && !options.some(({ value }) => value === picked)
		? [...options, { label, value: picked }]
		: options;

/** Search and filters of the finished runs, all kept in the address. */
export function MissionRunFilters({
	maps,
	servers,
	view,
}: Pick<MissionRunList, "maps" | "servers"> & { view: MissionRunsView }) {
	return (
		<ListToolbar
			search={
				<ListSearch label="Search runs" placeholder="Player, mission or map" />
			}
		>
			<ListFilters params={RUN_FILTERS} showLabel="Show runs">
				<ListFilter
					allLabel="All maps"
					label="Map"
					options={withPicked(
						maps.map((map) => ({ label: prettyMap(map), value: map })),
						view.map,
						prettyMap(view.map)
					)}
					param="map"
					value={view.map}
				/>
				<ListFilter
					allLabel="Any difficulty"
					label="Difficulty"
					options={TIER_OPTIONS}
					param="tier"
					value={view.tier}
				/>
				<ListFilter
					allLabel="Any mode"
					label="Mode"
					options={MODE_OPTIONS}
					param="mode"
					value={view.mode}
				/>
				{servers.length > 0 || view.server ? (
					<ListFilter
						allLabel="All servers"
						label="Server"
						options={withPicked(
							servers.map(({ id, name }) => ({ label: name, value: id })),
							view.server,
							"A server without runs"
						)}
						param="server"
						value={view.server}
					/>
				) : null}
				<ListFilter
					allLabel="Any class"
					label="Class"
					options={CLASS_OPTIONS}
					param="class"
					value={view.class}
				/>
			</ListFilters>
			<LinkSwitch
				checked={view.invalid}
				href={missionRunsHref({ ...view, invalid: !view.invalid, page: 1 })}
				label="Show invalid runs"
			/>
			<ClearListFilters params={[...RUN_FILTERS, "invalid"]} />
		</ListToolbar>
	);
}
