import { defineList, flag, oneOf } from "@hype/ui/lib/list-memory";

import { KINDS, type Kind, SORTS, type SortKey } from "./browser-model";

/** The order alone was kept under this name before (#1623). */
const OLD_SORT = "hype:servers:sort";

/**
 * What the server list keeps for the next visit (#1623). The search text is
 * not kept. `?favourites=1` in an address still opens the Favourites filter.
 */
export const SERVER_LIST = defineList<{
	favourites: boolean;
	kind: Kind | "";
	players: boolean;
	room: boolean;
	sort: SortKey;
}>(
	"servers",
	{
		favourites: flag(),
		kind: oneOf<Kind | "">(["", ...KINDS.map(({ key }) => key)], ""),
		players: flag(),
		room: flag(),
		sort: oneOf(
			SORTS.map(({ key }) => key),
			"best"
		),
	},
	{ old: (store) => ({ sort: store.getItem(OLD_SORT) }) }
);
