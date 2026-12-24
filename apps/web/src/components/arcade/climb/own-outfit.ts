/**
 * The signed-in player's own cosmetics for the climber, read once a page
 * from `/api/tf2/steam/me/equipped` (what each class has equipped in TF2).
 * Signed out, no linked Steam account, a private backpack or Steam away all
 * give the stock look (null), never an error: the climb plays on without it.
 */

import {
	type EquippedItem,
	playerEquippedSchema,
	TF2_STEAM_API_PATH,
} from "@hype/contracts/tf2-steam";
import { type OwnOutfit, ownOutfitOf } from "@hype/tf-stage";

import { loadoutOf } from "@/components/tf2/equipped-loadout";
import { ApiError, api } from "@/lib/api-client";

import type { Look } from "./climber";

type Classes = Record<Look["cls"], EquippedItem[]>;

let answer: Promise<Classes | null> | null = null;

/** True when the server said no (signed out, no Steam account): asking again
 * on this page gets the same answer. */
const refused = (error: unknown) =>
	error instanceof ApiError && error.status >= 400 && error.status < 500;

/** What each class wears, asked once a page; null when there is nothing
 * to show. An answer that never came is asked for again with the next look. */
function ownClasses(): Promise<Classes | null> {
	answer ??= api
		.get<unknown>(`${TF2_STEAM_API_PATH}/me/equipped`)
		.then((body) => {
			const read = playerEquippedSchema.safeParse(body);
			return read.success && !read.data.private ? read.data.classes : null;
		})
		.catch((error: unknown) => {
			if (!refused(error)) {
				answer = null;
			}
			return null;
		});
	return answer;
}

/** The player's own look for a class on a team, or null for the stock one. */
export async function fetchOwnOutfit(look: Look): Promise<OwnOutfit | null> {
	const classes = await ownClasses();
	const items = classes?.[look.cls];
	return items ? ownOutfitOf(loadoutOf(items), look.team) : null;
}
