// Every robot a mission sends (#1961), for a page that shows them one by one.

import { writeKv } from "./keyvalues";
import type { Bot, Mission, Spawner } from "./mission";
import { spawnerNodes } from "./pop-export";
import { partsOf } from "./squad";

/** The robots of one spawner, groups inside groups too. */
export function botsOf(spawner: Spawner | null): Bot[] {
	if (!spawner) {
		return [];
	}
	if (spawner.kind === "raw") {
		return partsOf(spawner).flatMap(({ robot }) => botsOf(robot));
	}
	return spawner.kind === "bot" ? [spawner] : [];
}

/** Each different robot once: those of the waves, then the support ones. Two
 * that a .pop file writes the same are the same. */
export function robotList({
	missions,
	waves,
}: Pick<Mission, "missions" | "waves">): Bot[] {
	const bots = [...waves.flatMap(({ spawns }) => spawns), ...missions].flatMap(
		({ spawner }) => botsOf(spawner)
	);
	const known = new Map<string, Bot>();
	for (const bot of bots) {
		const written = writeKv(spawnerNodes(bot));
		if (!known.has(written)) {
			known.set(written, bot);
		}
	}
	return [...known.values()];
}
