// Whether a map name is free (titantf/titan#1489). A game server that has a map
// never downloads it again, so a new file under a name in use would leave some
// servers and players with another map than the rest.
import { NewMapModel } from "@hype/db";

import { POOL_MISSIONS } from "../map-pools/catalog";
import workshopNames from "../map-pools/workshop-names.json";
import { isStockMap } from "./stock-maps";

/** Names without case, as the map library compares them. */
export const NAME_IGNORES_CASE = { locale: "en", strength: 2 } as const;

const WORKSHOP_NAMES: ReadonlySet<string> = new Set(
	Object.values(workshopNames).map((name) => name.toLowerCase())
);

/** A name no file of staff can have. */
export function reservedName(map: string): string | null {
	return isStockMap(map)
		? `${map} comes with Team Fortress 2. Give your map another name.`
		: null;
}

/**
 * Why a map that is not on FastDL still cannot have this name: servers have
 * one from somewhere else, and nothing tells whether it is the same file.
 */
export async function nameInUse(map: string): Promise<string | null> {
	const reserved = reservedName(map);
	if (reserved) {
		return reserved;
	}
	const name = map.toLowerCase();
	if (WORKSHOP_NAMES.has(name)) {
		return `Our servers already play ${map} from the Steam Workshop. Give this file another name.`;
	}
	if (Object.hasOwn(POOL_MISSIONS, name)) {
		return `Our servers already have ${map} with their game files. Give this file another name.`;
	}
	const listed = await NewMapModel.exists({ map }).collation(NAME_IGNORES_CASE);
	return listed
		? `${map} is already in the map list but not on FastDL, so servers may have another version of it. Give this file another name, or take ${map} out of the map list if no server has it.`
		: null;
}
