// Which maps each pool has and how many servers play it (titantf/titan#690):
// the map library shows staff where a map is played.
import {
	type MapPoolUsageList,
	type PoolCategory,
	playedMaps,
} from "@hype/contracts/staff-map-pools";
import {
	GameServerModel,
	MapPoolModel,
	MapPoolServerModel,
	type mongoose,
} from "@hype/db";

import { templatesByServer } from "../templates/lookup";
import { poolOf } from "../templates/resolve";

type Id = mongoose.Types.ObjectId;

/** Every pool by name. Servers that are switched off do not count. */
export async function poolUsage(): Promise<MapPoolUsageList> {
	const [pools, links, servers, templates] = await Promise.all([
		MapPoolModel.find()
			.sort({ name: 1 })
			.collation({ locale: "en", strength: 2 })
			.select("categories maps.group maps.map maps.off name")
			.lean<
				{
					_id: Id;
					categories?: PoolCategory[];
					maps: { group?: string; map: string; off?: boolean }[];
					name: string;
				}[]
			>(),
		MapPoolServerModel.find()
			.select("poolId serverId")
			.lean<{ poolId: Id | null; serverId: Id }[]>(),
		GameServerModel.find({ enabled: { $ne: false } })
			.select("_id")
			.lean<{ _id: Id }[]>(),
		templatesByServer(),
	]);
	const own = new Map(
		links.map(({ poolId, serverId }) => [String(serverId), poolId])
	);
	const playing = new Map<string, number>();
	for (const { _id } of servers) {
		const id = String(_id);
		const played = poolOf(own.get(id), templates.get(id));
		if (played) {
			const key = String(played);
			playing.set(key, (playing.get(key) ?? 0) + 1);
		}
	}
	return {
		items: pools.map(({ _id, categories, maps, name }) => ({
			id: String(_id),
			maps: [
				...new Set(
					playedMaps({ categories, maps }).map(({ map }) => map.toLowerCase())
				),
			],
			name,
			servers: playing.get(String(_id)) ?? 0,
		})),
	};
}
