// What a shared address asks for (#2031): a saved loadout by its code, items
// written in the link, or both. An older link of the Builder has both; the
// items win only where they differ from the saved loadout. No React here.

import type { TeamId } from "@hype/tf-stage";

import { classTitle } from "@/components/tf2/classes";
import {
	type LoadoutLink,
	readLoadout,
	writeLoadout,
} from "@/components/tf2/loadout-link";
import {
	type LoadoutPayload,
	payloadLoadout,
} from "@/components/tf2/loadouts/loadout-payload";

/** What a loadout in a link is called: its own name, or its class. */
export const linkTitle = ({ cls, name }: LoadoutLink): string =>
	name || `${classTitle(cls)} loadout`;

export type SearchParams = Readonly<
	Record<string, string | string[] | undefined>
>;

/** The loadout in a page's query, or null when it names no class. */
export function linkIn(params: SearchParams): LoadoutLink | null {
	const query = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		const [first] = [value].flat();
		if (first !== undefined) {
			query.set(key, first);
		}
	}
	return readLoadout(query.toString());
}

/** The items alone: a name and a team change nothing he wears. */
const items = (link: LoadoutLink): string =>
	writeLoadout({ ...link, name: "", team: "red" });

export interface Asked {
	/** The items of the link, where they are not the saved loadout's. */
	link: LoadoutLink | null;
	team: TeamId | undefined;
}

/** What to show for a link next to the saved loadout it names, if any. */
export function askedOf(
	link: LoadoutLink | null,
	saved: LoadoutPayload | null
): Asked {
	if (!link) {
		return { link: null, team: undefined };
	}
	const same =
		saved !== null &&
		(link.kit === null || items(link) === items(payloadLoadout(saved, "")));
	return { link: same ? null : link, team: link.team };
}
