// Where the Rafmod wiki writes about a block of the key list (#919). It has
// one page per part of a mission file, so most blocks share the page of the
// part they stand in. Links only: its text is not ours to copy.

import rafmodMap from "./keys.rafmod-map.json";
import rafmodMission from "./keys.rafmod-mission.json";
import rafmodRobot from "./keys.rafmod-robot.json";

const WIKI = "https://sigwiki.potato.tf/index.php";
const ENTITIES = "Additions_to_existing_entities";

const on = (blocks: object, page: string): [string, string][] =>
	Object.keys(blocks).map((block) => [block, page]);

const PAGES: ReadonlyMap<string, string> = new Map([
	...on(rafmodMap, "WaveSpawn"),
	...on(rafmodMission, "WaveSchedule"),
	...on(rafmodRobot, "TFBot"),
	["event", "TFBot"],
	["pointTemplate", ENTITIES],
	["pointTemplates", ENTITIES],
	["spellBookRoll", "WaveSchedule"],
	["templateEntity", "Entity_Modules"],
	["wave", "Wave"],
]);

/** The wiki page about a block, null when Rafmod adds nothing to it. */
export function wikiPage(block: string): string | null {
	const page = PAGES.get(block);
	return page ? `${WIKI}/${page}` : null;
}
