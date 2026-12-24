// Where a new map goes (titantf/titan#1489): every server it reaches, by
// itself, through its template or through the pool it plays, and the mission
// pools its missions go into.
import type { MapAddPlaces } from "@hype/contracts/staff-map-adds";
import type { MissionTarget } from "@hype/contracts/staff-mission-pools";
import {
	GameServerModel,
	MapPoolModel,
	MapPoolServerModel,
	ServerTemplateModel,
} from "@hype/db";

import { badRequest } from "../../../lib/errors";
import type { TemplateDoc } from "../templates/lookup";
import { poolOf } from "../templates/resolve";

export interface MapReach {
	/** The servers that are told to get the map: not those switched off. */
	askIds: string[];
	/** Where its missions are switched on. */
	missionTargets: MissionTarget[];
	/** Every server the add changes something for. */
	serverIds: string[];
}

/** 400 when a picked pool, server or template no longer exists. */
export async function assertPlacesExist(places: MapAddPlaces): Promise<void> {
	const count = (ids: readonly string[]) => new Set(ids).size;
	const [pools, servers, templates] = await Promise.all([
		MapPoolModel.countDocuments({ _id: { $in: places.poolIds } }),
		GameServerModel.countDocuments({ _id: { $in: places.serverIds } }),
		ServerTemplateModel.countDocuments({ _id: { $in: places.templateIds } }),
	]);
	if (pools < count(places.poolIds)) {
		throw badRequest("A map pool you picked no longer exists");
	}
	if (servers < count(places.serverIds)) {
		throw badRequest("A server you picked is no longer in the registry");
	}
	if (templates < count(places.templateIds)) {
		throw badRequest("A server template you picked no longer exists");
	}
}

/** What the places reach now. */
export async function reachOf(places: MapAddPlaces): Promise<MapReach> {
	const [servers, links, templates] = await Promise.all([
		GameServerModel.find().select("enabled").lean(),
		MapPoolServerModel.find({ poolId: { $in: places.poolIds } })
			.select("poolId serverId")
			.lean(),
		ServerTemplateModel.find()
			.select("poolId serverIds")
			.lean<Pick<TemplateDoc, "_id" | "poolId" | "serverIds">[]>(),
	]);
	const pools = new Set(places.poolIds);
	const picked = new Set(places.serverIds);
	const ownPool = new Map(
		links.map((link) => [String(link.serverId), String(link.poolId)])
	);
	const templateOf = new Map(
		templates.flatMap((template) =>
			template.serverIds.map((id) => [String(id), template] as const)
		)
	);
	// A template that gives its servers a picked pool counts as picked.
	const pickedTemplates = new Set(places.templateIds);
	for (const { _id, poolId, serverIds } of templates) {
		if (poolId && pools.has(String(poolId)) && serverIds.length > 0) {
			pickedTemplates.add(String(_id));
		}
	}

	const reached = servers.filter((server) => {
		const id = String(server._id);
		const template = templateOf.get(id);
		const plays = poolOf(
			ownPool.get(id),
			template && {
				plugins: [],
				poolId: template.poolId ? String(template.poolId) : null,
			}
		);
		return (
			picked.has(id) ||
			(template && pickedTemplates.has(String(template._id))) ||
			(plays !== null && pools.has(plays))
		);
	});
	const serverIds = reached.map((server) => String(server._id));
	return {
		askIds: reached
			.filter(
				(server) => server.enabled !== false || picked.has(String(server._id))
			)
			.map((server) => String(server._id)),
		missionTargets: [
			...[...pickedTemplates].map(
				(templateId): MissionTarget => ({ scope: "template", templateId })
			),
			// One that has it from its template needs no pool of its own.
			...serverIds
				.filter((id) => {
					const template = templateOf.get(id);
					return !(template && pickedTemplates.has(String(template._id)));
				})
				.map((serverId): MissionTarget => ({ scope: "server", serverId })),
		],
		serverIds,
	};
}

/** The places of a stored add. */
export const placesOf = (row: {
	poolIds: readonly unknown[];
	serverIds: readonly unknown[];
	templateIds: readonly unknown[];
}): MapAddPlaces => ({
	poolIds: row.poolIds.map(String),
	serverIds: row.serverIds.map(String),
	templateIds: row.templateIds.map(String),
});
