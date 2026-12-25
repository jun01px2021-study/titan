// `!drops` (titantf/titan#1954): the Recent drops page in game: the newest
// finds, by kind and quality, your own, and the best of the day. It only
// reads. The history of one copy (its serial) stays on the website.
import { formatSpan } from "@hype/contracts/contract-time";
import type { DropRow } from "@hype/contracts/item-history";
import {
	DROP_HOWS,
	DROPS_PAGE_SIZE,
	type DropHow,
	NOTABLE_MIN_QUALITY,
} from "@hype/contracts/item-history-limits";
import type { ItemGiftVia, ItemGiftView } from "@hype/contracts/item-origin";
import { ITEM_QUALITIES, type ItemQuality } from "@hype/contracts/items";
import { fullNumber } from "@hype/contracts/number-format";
import { ProfileModel } from "@hype/db";
import { decodeCursor, encodeCursor } from "@hype/db/lib/pagination";

import { notFound } from "../../../lib/errors";
import { copyDetail, copyName } from "../../inventory/copy-words";
import { dropsSummary, listDrops } from "../../inventory/drops-views";
import {
	hidesItems,
	PRIVACY_FIELDS,
	type PrivacySettings,
} from "../../inventory/history-players";
import type { MenuPlayer, MenuRow, MenuScreen, PlayerMenu } from "./types";

const SITE = "/drops";
const TITLE = "Recent drops";
const BEST = "best";
const SERVERS = "servers";
/** The view of the website without a quality: rare finds, unboxes and gifts. */
const NOTABLE = "notable";
/** With this lowest quality the feed lists every row. */
const EVERY: ItemQuality = "Common";
/** Qualities named in the count of today. */
const TODAY_SHOWN = 4;

/** A list, or the choice of its kind or quality; then the last row shown. */
const LIST_PAGE = /^([lkq]):([a-z]+):([A-Za-z]+)(?::([0-7][0-9a-f]{23}))?$/;
const MINE_PAGE = /^mine(?::([0-7][0-9a-f]{23}))?$/;
/** An id of 2038 or earlier, so that the id after it always exists. */
const DROP_PAGE = /^d:([0-7][0-9a-f]{23})$/;

/** What the website's filters hold: null is all kinds, or the notable rows. */
interface Filters {
	how: DropHow | null;
	quality: ItemQuality | null;
}

interface PrivacyRow {
	settings?: PrivacySettings;
}

const HOW_NAMES: Record<DropHow, string> = {
	craft: "Crafts",
	drop: "Drops",
	gift: "Gifts",
	reward: "Rewards",
	unbox: "Unboxes",
};

/* The words of the website (apps/web components/items/drops/drop-text.ts). */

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

const HOW_TEXT: Record<DropHow, (activity: string) => string> = {
	craft: (activity) => CRAFT_OF[activity] ?? "crafted",
	drop: () => "dropped",
	gift: () => "received as a gift",
	reward: (activity) => REWARD_OF[activity] ?? "reward",
	unbox: () => "unboxed",
};

/** A giver who is private is not named by the feed. */
function giftText({ giver, kind, via }: ItemGiftView): string {
	if (kind === "staff-grant") {
		return "received as a staff grant";
	}
	if (kind === "giveaway") {
		return `won in a giveaway${giver ? ` by ${giver.name}` : ""}`;
	}
	const occasion = via ? (GIFT_FOR[via] ?? "") : "";
	return `gifted${giver ? ` by ${giver.name}` : ""}${occasion}`;
}

/** "unboxed from Supply Chest on Dodgeball #1 (tfdb_octagon)". */
function howText({ activity, gift, how, server, source }: DropRow): string {
	if (gift) {
		return giftText(gift);
	}
	const map = server?.map ? ` (${server.map})` : "";
	return [
		HOW_TEXT[how](activity ?? ""),
		source ? ` from ${source.name}` : "",
		server?.name ? ` on ${server.name}${map}` : "",
	].join("");
}

function itemText({ item, quantity }: DropRow): string {
	const many = quantity > 1 ? `${fullNumber(quantity)}x ` : "";
	return `${many}${item.quality} ${copyName(item)}`;
}

/* ---------------------------------- rows ---------------------------------- */

const pageRow = (id: string, text: string): MenuRow => ({
	id,
	kind: "page",
	text,
});

const dropRow = (row: DropRow): MenuRow =>
	pageRow(`d:${row.id}`, itemText(row));

const howName = (how: DropHow | null) => (how ? HOW_NAMES[how] : "All");

const qualityName = (quality: ItemQuality | null): string => {
	if (quality === EVERY) {
		return "All";
	}
	return quality ? `${quality} and better` : "Rare finds";
};

/** "l:unbox:Epic": a page id carries both filters. */
const pageOf = (kind: "k" | "l" | "q", { how, quality }: Filters) =>
	`${kind}:${how ?? "all"}:${quality ?? NOTABLE}`;

/** The address of the same view on the website. */
function siteOf({ how, quality }: Filters): string {
	const query = new URLSearchParams({
		...(how ? { how } : {}),
		...(quality ? { quality } : {}),
	}).toString();
	return query ? `${SITE}?${query}` : SITE;
}

/** The feed's own cursor is longer than a page id; its row id is enough. */
const cursorOf = (before?: string) =>
	before ? encodeCursor(before, before) : undefined;

function olderRow(page: string, nextCursor: string | null): MenuRow[] {
	const last = decodeCursor(nextCursor);
	return last ? [pageRow(`${page}:${last.id}`, "Older")] : [];
}

/* ---------------------------------- pages --------------------------------- */

async function listRows(filters: Filters, before?: string): Promise<MenuRow[]> {
	const { items, nextCursor } = await listDrops(
		{ how: filters.how ?? undefined, quality: filters.quality ?? undefined },
		{ cursor: cursorOf(before), limit: DROPS_PAGE_SIZE }
	);
	return [
		pageRow(pageOf("k", filters), `Kind: ${howName(filters.how)}`),
		{
			...pageRow(
				pageOf("q", filters),
				`Quality: ${qualityName(filters.quality)}`
			),
			gap: true,
		},
		...items.map(dropRow),
		...olderRow(pageOf("l", filters), nextCursor),
	];
}

const NOTABLE_TEXT = `${NOTABLE_MIN_QUALITY} and better, every unbox and every gift. Newest first.`;

const listText = ({ quality }: Filters) =>
	quality ? "Newest first." : NOTABLE_TEXT;

async function firstPage(): Promise<MenuScreen> {
	const [{ today }, rows] = await Promise.all([
		dropsSummary(),
		listRows({ how: null, quality: null }),
	]);
	return {
		page: "",
		rows: [
			pageRow("mine", "Your finds"),
			pageRow(BEST, "Best of the last 24 hours"),
			{ ...pageRow(SERVERS, "Luckiest servers"), gap: true },
			...rows,
		],
		site: SITE,
		text: [
			`${fullNumber(today)} ${today === 1 ? "item" : "items"} found today (UTC).`,
			NOTABLE_TEXT,
		],
		title: TITLE,
	};
}

async function listPage(filters: Filters, before?: string) {
	const rows = await listRows(filters, before);
	const none = !rows.some(({ id }) => id.startsWith("d:"));
	return {
		rows,
		site: siteOf(filters),
		text: [none ? "Nothing here yet." : listText(filters)],
		title: `${TITLE} -> ${filters.how ? HOW_NAMES[filters.how] : "Latest"}`,
	};
}

const kindPage = (filters: Filters): MenuScreen => ({
	rows: [null, ...DROP_HOWS].map((how) =>
		pageRow(pageOf("l", { ...filters, how }), howName(how))
	),
	site: siteOf(filters),
	title: `${TITLE} -> Kind`,
});

const qualityPage = (filters: Filters): MenuScreen => ({
	rows: [null, ...ITEM_QUALITIES].map((quality) =>
		pageRow(pageOf("l", { ...filters, quality }), qualityName(quality))
	),
	site: siteOf(filters),
	text: [`Rare finds: ${NOTABLE_MIN_QUALITY} and better, unboxes and gifts.`],
	title: `${TITLE} -> Quality`,
});

/** The feed lists nobody by name whose profile or inventory is private. */
async function isPrivate({ userId }: MenuPlayer): Promise<boolean> {
	const profile = await ProfileModel.findOne(
		{ userId },
		PRIVACY_FIELDS
	).lean<PrivacyRow>();
	return hidesItems(profile?.settings);
}

async function minePage(player: MenuPlayer, before?: string) {
	const [{ items, nextCursor }, hidden] = await Promise.all([
		listDrops(
			{ player: player.steamId, quality: EVERY },
			{ cursor: cursorOf(before), limit: DROPS_PAGE_SIZE }
		),
		isPrivate(player),
	]);
	const none = items.length === 0 ? "Nothing here yet." : "Newest first.";
	return {
		rows: [...items.map(dropRow), ...olderRow("mine", nextCursor)],
		site: SITE,
		text: [
			hidden
				? "Your profile or inventory is private, so this list does not show your finds."
				: none,
		],
		title: `${TITLE} -> Your finds`,
	};
}

async function bestPage(): Promise<MenuScreen> {
	const { best, byQuality } = await dropsSummary();
	const today = byQuality
		.slice(0, TODAY_SHOWN)
		.map(({ count, quality }) => `${fullNumber(count)} ${quality}`)
		.join(", ");
	return {
		rows: best.map(dropRow),
		site: SITE,
		text: [
			best.length === 0
				? "No rare finds in the last 24 hours."
				: "The best finds of the last 24 hours.",
			today ? `Found today (UTC): ${today}.` : "",
		],
		title: `${TITLE} -> Best`,
	};
}

async function serversPage(): Promise<MenuScreen> {
	const { servers } = await dropsSummary();
	return {
		rows: servers.map(({ id, name, notable, total }) => ({
			id: `s:${id}`,
			kind: "info",
			text: `${fullNumber(notable)} of ${fullNumber(total)}: ${name}`,
		})),
		site: SITE,
		text: [
			servers.length === 0
				? "No finds on our servers in the last 24 hours."
				: "Rare finds of all finds, last 24 hours.",
		],
		title: `${TITLE} -> Luckiest servers`,
	};
}

/** The row with this id, under the same privacy rules as the list. */
async function findDrop(id: string): Promise<DropRow | undefined> {
	const after = (BigInt(`0x${id}`) + 1n).toString(16).padStart(24, "0");
	const { items } = await listDrops(
		{ quality: EVERY },
		{ cursor: cursorOf(after), limit: 1 }
	);
	return items.find((row) => row.id === id);
}

async function dropPage(id: string): Promise<MenuScreen> {
	const row = await findDrop(id);
	if (!row) {
		throw notFound("That find is no longer listed.");
	}
	return {
		rows: [],
		site: row.serial ? `/item/${row.serial}` : SITE,
		text: [
			itemText(row),
			`Player: ${row.player.name}`,
			`How: ${howText(row)}`,
			`${formatSpan(Date.now() - Date.parse(row.at))} ago`,
			copyDetail(row.item) ?? "",
		],
		title: `${TITLE} -> One find`,
	};
}

/** Null for a page id with a kind or a quality that does not exist. */
function filtersOf(how: string, quality: string): Filters | null {
	const kind = DROP_HOWS.find((one) => one === how) ?? null;
	const lowest = ITEM_QUALITIES.find((one) => one === quality) ?? null;
	const known =
		(kind !== null || how === "all") &&
		(lowest !== null || quality === NOTABLE);
	return known ? { how: kind, quality: lowest } : null;
}

async function filteredPage(page: string): Promise<MenuScreen> {
	const [, kind, how, quality, before] = LIST_PAGE.exec(page) ?? [];
	const filters = how && quality ? filtersOf(how, quality) : null;
	if (!filters) {
		throw notFound();
	}
	if (kind === "l") {
		return await listPage(filters, before);
	}
	return kind === "k" ? kindPage(filters) : qualityPage(filters);
}

const screen: PlayerMenu["screen"] = async (player, page) => {
	if (page === "") {
		return await firstPage();
	}
	if (page === BEST) {
		return await bestPage();
	}
	if (page === SERVERS) {
		return await serversPage();
	}
	const mine = MINE_PAGE.exec(page);
	if (mine) {
		return await minePage(player, mine[1]);
	}
	const [, drop] = DROP_PAGE.exec(page) ?? [];
	return drop ? await dropPage(drop) : await filteredPage(page);
};

export const dropsMenu: PlayerMenu = { screen };
