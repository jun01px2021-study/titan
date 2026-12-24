// Which game modes the map being played belongs to (titantf/titan#1977). The
// Multi-Mod server plays every mode under one tag, so its tag says nothing of
// the round: without this, a Dodgeball goal ranked as one that never counts
// there, and was the first to go when a player holds more than the game takes
// (./game-fit.ts, keepForServer). For the order of the list only.
import type { GameMode } from "@hype/contracts/game-modes";
import { sameMap } from "@hype/contracts/server-rotation";

import { modeOfGroup } from "../../servers/rotation-modes";
import { loadRotations } from "../../servers/rotations";
import { type GameServerAt, serverModes } from "./game-fit";
import { modesOfMap } from "./round-side";

/** The mode of the Multi-Mod server's tag. */
const MULTI_MOD = "x1000";

/**
 * The modes of the map on the Multi-Mod server: by the groups its rotation has
 * the map in, and by the map's name. Undefined on every other server, where
 * the tags say it.
 */
export async function modesOnMap({
	id,
	map,
	tags,
}: GameServerAt & { id: unknown }): Promise<GameMode[] | undefined> {
	const tagged = serverModes(tags, map);
	if (map === "" || tagged.length !== 1 || tagged[0]?.id !== MULTI_MOD) {
		return;
	}
	const rotation = (await loadRotations()).get(String(id));
	const groups = (rotation?.groups ?? [])
		.filter((group) => group.maps.some((other) => sameMap(other, map)))
		.map((group) => modeOfGroup(group.name));
	const named = [...modesOfMap(map), ...groups.filter((mode) => mode !== null)];
	// In a group of no mode ("Casual") the map plays the server's own.
	const own = named.length === 0 || groups.includes(null) ? tagged : [];
	return [...new Set([...named, ...own])];
}
