/**
 * The share card of a suggested change (#1706): the weapon or subtitle, what
 * changes on it, who suggested it and the votes. Null when there is none.
 */
import {
	BALANCE_LISTS,
	isBanList,
	listItem,
	listItemName,
} from "@hype/contracts/balance/lists";
import {
	type BalanceSuggestion,
	suggestedChanges,
} from "@hype/contracts/balance/suggestions";

import { modeCover } from "@/components/servers/modes";
import { changeLine } from "@/lib/balance/stat-words";

import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { clampText, formatCount } from "./text";
import { CARD_CACHE } from "./theme";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const ALT_TEXT = 200;

export async function loadBalance(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(id && OBJECT_ID.test(id))) {
		return null;
	}
	const suggestion = await cardRead<BalanceSuggestion>(
		`/api/balance/suggestions/${id}`,
		CARD_CACHE.vote
	);
	if (!suggestion) {
		return null;
	}
	const { after, author, before, downvotes, list, upvotes, weapon } =
		suggestion;
	const text = suggestedChanges(before, after).map(changeLine).join(", ");
	return {
		alt: clampText(
			`A suggested change to ${listItemName(list, weapon.name)} on Titan's ${BALANCE_LISTS[list].where}: ${text}`,
			ALT_TEXT
		),
		art: { kind: "cover", src: modeCover("classic") },
		facts: [
			{ label: "For", value: formatCount(upvotes) },
			{ label: "Against", value: formatCount(downvotes) },
		],
		kind: `${BALANCE_LISTS[list].label} ${isBanList(list) ? "weapon ban" : listItem(list)} vote`,
		person: { avatar: author.avatar || null, name: author.name },
		text,
		title: weapon.name,
	};
}
