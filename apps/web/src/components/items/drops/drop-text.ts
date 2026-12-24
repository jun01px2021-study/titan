// How a drops feed row was received, in plain words, and the feed's filter
// state as it sits in the URL. Pure: the row component turns the parts into
// chips (see ../history/event-text.ts for `Part`).
import type { DropRow } from "@hype/contracts/item-history";
import {
	DROP_HOWS,
	DROPS_PAGE_SIZE,
	type DropHow,
} from "@hype/contracts/item-history-limits";
import type {
	ItemGiftVia,
	ItemGiftView,
	ItemGiver,
} from "@hype/contracts/item-origin";
import {
	ITEM_QUALITIES,
	type ItemQuality,
	normalizeQuality,
} from "@hype/contracts/items";

import type { Part } from "../history/event-text";

/** What the player was doing, for rewards (`DropRow.activity`). */
const REWARD_OF: Record<string, string> = {
	battlepass: "battle pass reward",
	challenge: "campaign reward",
	"community-challenge": "community goal reward",
	contract: "contract reward",
	"daily-streak": "posting streak reward",
	game: "reward",
	"level-up": "level up reward",
	mission: "mission reward",
	quest: "daily contract reward",
	"reward-chest": "reward chest",
	season: "season reward",
	"weekly-playtime": "weekly play time reward",
};

const CRAFT_OF: Record<string, string> = {
	blueprint: "crafted from a blueprint",
	"card-set": "crafted from a card set",
};

/** The verb of each kind of row; rewards and crafts may name the activity. */
const HOW_TEXT: Record<DropHow, (row: DropRow) => string> = {
	craft: (row) => CRAFT_OF[row.activity ?? ""] ?? "crafted",
	drop: () => "dropped",
	gift: () => "received as a gift",
	reward: (row) => REWARD_OF[row.activity ?? ""] ?? "reward",
	unbox: () => "unboxed",
};

/** "unboxed from Supply Chest on Dodgeball #1 (tfdb_octagon)". */
export function dropParts(row: DropRow): Part[] {
	const parts: Part[] = [HOW_TEXT[row.how](row)];
	if (row.source) {
		parts.push(" from ", { item: row.source });
	}
	if (row.server?.name) {
		parts.push(
			row.server.map
				? ` on ${row.server.name} (${row.server.map})`
				: ` on ${row.server.name}`
		);
	}
	return parts;
}

/** The occasion of a gift parcel, or how the gift was given (#1106). */
const GIFT_FOR: Partial<Record<ItemGiftVia, string>> = {
	"basket-of-eggs": " from a Basket of Eggs",
	birthday: " for their birthday",
	gift_wrap: " in Gift Wrap",
	giftapult: " with a Giftapult",
	"secret-santa": " for Secret Santa",
	"stack-of-chests": " from a Stack of Chests",
	supply: " with a supply order",
	trade: " in a trade",
};

/** A giver as a sentence part: the API only names a giver who is public. */
const giverPart = (giver: ItemGiver): Part => ({
	player: { ...giver, private: false },
});

/**
 * A gift row (#1061): "Dana gifted Frying Pan to Alex for Secret Santa",
 * "Alex won Frying Pan in a giveaway by Dana", "Alex received Frying Pan as
 * a staff grant". A giver the API does not name (unknown, or a staff
 * member) is left out of the sentence.
 */
function giftParts(row: DropRow, gift: ItemGiftView): Part[] {
	const player: Part = { player: row.player };
	const item: Part = { item: row.item };
	const giver = gift.giver ? giverPart(gift.giver) : null;
	if (gift.kind === "staff-grant") {
		return [player, " received ", item, " as a staff grant"];
	}
	if (gift.kind === "giveaway") {
		const won: Part[] = [player, " won ", item, " in a giveaway"];
		return giver ? [...won, " by ", giver] : won;
	}
	const parts: Part[] = giver
		? [giver, " gifted ", item, " to ", player]
		: [player, " received ", item, " as a gift"];
	const occasion = gift.via ? GIFT_FOR[gift.via] : undefined;
	return occasion ? [...parts, occasion] : parts;
}

/**
 * The whole sentence of a row: "Dana unboxed from Supply Chest", or a gift's
 * own wording ("Dana gifted Frying Pan to Alex").
 */
export function dropStory(row: DropRow): Part[] {
	return row.gift
		? giftParts(row, row.gift)
		: [{ player: row.player }, " ", ...dropParts(row)];
}

/* --------------------------------- filters -------------------------------- */

/** The feed's two API reads (the server page and the browser ask alike). */
export const DROPS_PATH = "/api/items/drops";
export const DROPS_SUMMARY_PATH = "/api/items/drops/summary";

export interface DropFilters {
	how: DropHow | null;
	/** Null is the default view: notable rows only. */
	quality: ItemQuality | null;
}

export const HOW_CHIPS: readonly { label: string; value: DropHow | null }[] = [
	{ label: "All", value: null },
	{ label: "Drops", value: "drop" },
	{ label: "Unboxes", value: "unbox" },
	{ label: "Crafts", value: "craft" },
	{ label: "Rewards", value: "reward" },
	{ label: "Gifts", value: "gift" },
];

type RawParam = string | string[] | undefined;

const one = (value: RawParam): string | undefined =>
	Array.isArray(value) ? value[0] : value;

/** Filters from the page's query (`?how=unbox&quality=Rare`); bad values are ignored. */
export function parseDropFilters(query: {
	how?: RawParam;
	quality?: RawParam;
}): DropFilters {
	const how = one(query.how);
	return {
		how: (DROP_HOWS as readonly string[]).includes(how ?? "")
			? (how as DropHow)
			: null,
		quality: normalizeQuality(one(query.quality)),
	};
}

/** A filter state as query keys (absent keys are left out). */
const dropQuery = (
	filters: DropFilters
): { how?: DropHow; quality?: ItemQuality } => ({
	...(filters.how ? { how: filters.how } : {}),
	...(filters.quality ? { quality: filters.quality } : {}),
});

/** The API query of one page of a filter state (the server page and the browser ask alike). */
export const dropsApiQuery = (filters: DropFilters) => ({
	...dropQuery(filters),
	limit: DROPS_PAGE_SIZE,
});

/** `/drops?how=unbox&quality=Rare`; the default view is plain `/drops`. */
export function dropsHref(filters: DropFilters): string {
	const params = new URLSearchParams(dropQuery(filters));
	const query = params.toString();
	return query ? `/drops?${query}` : "/drops";
}

/** Options of the minimum quality control, lowest first. */
export const QUALITY_OPTIONS: readonly ItemQuality[] = ITEM_QUALITIES;

/**
 * Rows of `fresh` that are newer than `newestId`, newest first. Feed ids are
 * ObjectIds: 24 hex characters that grow with time, so text order is time
 * order. Without a newest id every row is new.
 */
export function newerThan<T extends { id: string }>(
	fresh: readonly T[],
	newestId: string | null
): T[] {
	return newestId ? fresh.filter((row) => row.id > newestId) : [...fresh];
}

/** `first` then `rest`, each id once (the first sighting wins). */
export function mergeById<T extends { id: string }>(
	first: readonly T[],
	rest: readonly T[]
): T[] {
	const seen = new Set<string>();
	const merged: T[] = [];
	for (const row of [...first, ...rest]) {
		if (!seen.has(row.id)) {
			seen.add(row.id);
			merged.push(row);
		}
	}
	return merged;
}
