// Game servers and maps in a text (#1757): who plays there now. A server that
// is not in the server list is not available, and a card never has its
// address: the name says which one it is.
import { MAP_MODE_LABEL } from "@hype/contracts/maps-limits";
import { cleanServerName } from "@hype/contracts/server-name";

import { findMap } from "../../maps/detail";
import { mapKey } from "../../maps/keys";
import { liveMapCounts, toSummary } from "../../maps/list";
import { getServerViews, type ServerView } from "../../servers/live";
import {
	cardOf,
	count,
	type PageBody,
	type PageSource,
	searchIn,
} from "./source";

function serverBody({ id, state }: ServerView): PageBody {
	const title = cleanServerName(state?.hostname ?? "") || `Server ${id}`;
	if (!state) {
		return cardOf({ facts: [{ label: "Status", value: "Offline" }], title });
	}
	const { currentWave, mapCover, mapName, missionName, totalWaves } = state;
	return cardOf({
		action: "Join",
		facts: [
			{
				label: "Players",
				value: `${count(state.players)} of ${count(state.slots)}`,
			},
			{ label: "Map", value: mapName || state.map },
			...(missionName ? [{ label: "Mission", value: missionName }] : []),
			...(currentWave > 0 && totalWaves > 0
				? [{ label: "Wave", value: `${currentWave} of ${totalWaves}` }]
				: []),
		],
		image: mapCover || null,
		title,
	});
}

export const serverPages: PageSource = {
	cards: async (refs) => {
		const wanted = new Set(refs);
		const { views } = await getServerViews(Date.now(), false);
		return new Map(
			views
				.filter((view) => wanted.has(view.serverId))
				.map((view) => [view.serverId, serverBody(view)])
		);
	},
	search: searchIn("server", "servers"),
};

type LiveCounts = Awaited<ReturnType<typeof liveMapCounts>>;

async function mapBody(
	ref: string,
	live: LiveCounts
): Promise<PageBody | null> {
	const found = await findMap(ref);
	if (!found) {
		return null;
	}
	const { facts, map } = found;
	const summary = toSummary(map, facts, undefined, live.get(mapKey(map.name)));
	const { cover, mode, playersNow, rating, title } = summary;
	return cardOf({
		facts: [
			{ label: "Mode", value: MAP_MODE_LABEL[mode] },
			...(playersNow > 0
				? [{ label: "Playing now", value: count(playersNow) }]
				: []),
			...(rating.count > 0
				? [{ label: "Rating", value: `${rating.average.toFixed(1)} of 5` }]
				: []),
		],
		image: cover?.url || null,
		title,
	});
}

export const mapPages: PageSource = {
	cards: async (refs) => {
		const live = await liveMapCounts(new Date());
		const found = await Promise.all(
			refs.map(async (ref) => ({ body: await mapBody(ref, live), ref }))
		);
		return new Map(
			found.flatMap(({ body, ref }): [string, PageBody][] =>
				body ? [[ref, body]] : []
			)
		);
	},
	search: searchIn("map", "maps"),
};
