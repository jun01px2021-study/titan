// Workshop maps by name (titantf/titan#763). A pool, and a server's next map,
// can name one by its id ("workshop_3239201271"), which tells players nothing
// and has no map page. ./workshop-names.json (written by `bun run
// game:missions` from the Hub's map cycle) has the map file's name by id.
import table from "./workshop-names.json";

const NAMES = new Map<string, string>(Object.entries(table));
/** `workshop_<id>` in a map cycle, `workshop/<id>` in a map command. */
const BY_ID = /^workshop[_/](\d+)$/i;

const FROM_WORKSHOP: ReadonlySet<string> = new Set(NAMES.values());

/** A server cannot change to such a map by its file name alone. */
export const isWorkshopMap = (map: string): boolean =>
	BY_ID.test(map) || FROM_WORKSHOP.has(map);

/** The map's own name for a Workshop id; any other name as it is. */
export const workshopMapName = (map: string): string =>
	NAMES.get(BY_ID.exec(map)?.[1] ?? "") ?? map;
