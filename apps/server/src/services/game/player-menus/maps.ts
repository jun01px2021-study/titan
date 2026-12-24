// `!maps` and `!maps <name>` (titantf/titan#1954): the map being played, the
// most played maps, and a page per map with its rating, its records and the
// player's own stars. Rating follows the rules of `!rate`.
import type { MapDetail, MapSummary } from "@hype/contracts/maps";
import { MAP_MODE_LABEL, MAP_NAME_RE } from "@hype/contracts/maps-limits";
import { fullNumber } from "@hype/contracts/number-format";
import { bareMap } from "@hype/contracts/server-rotation";
import { GamePresenceModel, GameServerModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { mapsRate } from "@hype/game-contract";

import { HttpError, notFound, tooManyRequests } from "../../../lib/http";
import { findMap, getMapDetail } from "../../maps/detail";
import { mapKey } from "../../maps/keys";
import { listMaps, toSummary } from "../../maps/list";
import { rateMap, ratingStatus } from "../../maps/rating";
import { liveRowOf } from "../../servers/live-state/read";
import { forbiddenError } from "../../workshop/common";
import { bumpMinuteCount } from "../core/rate-windows";
import type { ObjectId } from "../core/types";
import { fitText, MENU_WIDTH } from "./screen";
import type {
	MenuAct,
	MenuPlayer,
	MenuRow,
	MenuScreen,
	PlayerMenu,
} from "./types";

const TITLE = "Maps";
const SITE = "/maps";
const FIND_PAGE = "find:";
const MAP_PAGE = "m:";
const RATE_PAGE = "r:";
const RATE_ACTION = "rate:";
const RATE_RE = /^rate:([1-5])$/;
/** Longest page id and address the game takes. */
const ID_MAX = 63;
const LIST_MAX = 60;
const NAME_MAX = 20;
const RATES_PER_MINUTE = mapsRate.limits.perPlayerPerMinute ?? 6;

/** The words of the `!rate` menu, best first. */
const STARS: readonly (readonly [stars: number, text: string])[] = [
	[5, "5 stars: Love it"],
	[4, "4 stars: Good"],
	[3, "3 stars: Fine"],
	[2, "2 stars: Meh"],
	[1, "1 star: Skip it"],
];

const RECORD_TITLES: Readonly<Record<string, string>> = {
	"fastest-round": "Fastest round",
	"longest-round": "Longest round",
	"most-kills-life": "Most kills in one life",
};

type Rating = Pick<MapSummary["rating"], "average" | "count">;
type RatingStatus = Awaited<ReturnType<typeof ratingStatus>>;

const counted = (count: number, word: string): string =>
	`${fullNumber(count)} ${word}${count === 1 ? "" : "s"}`;

/** Whether a page id can hold the name; the few longer ones are left out. */
const hasPage = (name: string): boolean =>
	MAP_NAME_RE.test(name) && name.length + MAP_PAGE.length <= ID_MAX;

const ratedText = ({ average, count }: Rating): string =>
	count > 0
		? `rated ${average.toFixed(1)} by ${counted(count, "player")}`
		: "not rated yet";

const playMore = (minutes: number, title: string): string =>
	`Play ${counted(minutes, "more minute")} on ${title} to rate it.`;

/** A length as the website writes it: "42s", "8m 42s", "1h 2m". */
function lengthText(seconds: number): string {
	const total = Math.max(0, Math.round(seconds));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const parts =
		h > 0
			? [`${h}h`, m > 0 ? `${m}m` : ""]
			: [m > 0 ? `${m}m` : "", total % 60 > 0 ? `${total % 60}s` : ""];
	return parts.filter(Boolean).join(" ") || "0s";
}

/* ---------------------------------- where --------------------------------- */

/** The player's newest session: the menu is only served while it lasts. */
const visitOf = (steamId: string) =>
	GamePresenceModel.findOne({ steamId }, { map: 1, serverId: 1 })
		.sort({ startedAt: -1 })
		.lean<{ map?: string | null; serverId: ObjectId }>();

/** A known map's card without its play numbers, or null. */
async function cardOf(name: string): Promise<MapSummary | null> {
	const found = hasPage(name) ? await findMap(name) : null;
	return found ? toSummary(found.map, found.facts, undefined, undefined) : null;
}

async function playedNow(steamId: string): Promise<MapSummary | null> {
	const visit = await visitOf(steamId);
	if (!visit) {
		return null;
	}
	// A session outlives a map change, so the server's own word comes first.
	const live = await liveRowOf(visit.serverId);
	return cardOf(bareMap(live?.map || visit.map || ""));
}

/* ---------------------------------- lists --------------------------------- */

/** "Badlands: 4.3", or the file name where two maps share a title. */
function mapRows(maps: readonly MapSummary[]): MenuRow[] {
	const seen = new Set<string>();
	const shared = new Set<string>();
	for (const { title } of maps) {
		(seen.has(title) ? shared : seen).add(title);
	}
	return maps.map(({ name, rating, title }) => {
		const stars = rating.count > 0 ? `: ${rating.average.toFixed(1)}` : "";
		const shown = shared.has(title) ? name : title;
		return {
			id: MAP_PAGE + name,
			kind: "page",
			text: fitText(shown, MENU_WIDTH - stars.length) + stars,
		};
	});
}

async function firstScreen(steamId: string): Promise<MenuScreen> {
	const [now, { items }] = await Promise.all([
		playedNow(steamId),
		listMaps({ limit: LIST_MAX, q: "", sort: "played" }),
	]);
	const nowKey = now ? mapKey(now.name) : "";
	const others = items
		.filter(({ name }) => hasPage(name) && mapKey(name) !== nowKey)
		.slice(0, now ? LIST_MAX - 1 : LIST_MAX);
	const rows = mapRows(others);
	if (now) {
		rows.unshift({
			gap: rows.length > 0,
			id: MAP_PAGE + now.name,
			kind: "page",
			text: `Now: ${now.title}`,
		});
	}
	return {
		rows,
		site: SITE,
		text: [
			others.length > 0
				? "Most played first, with their rating. Type !maps and a name to find one."
				: "No other maps to show yet.",
		],
		title: TITLE,
	};
}

async function findScreen(
	player: MenuPlayer,
	typed: string
): Promise<MenuScreen> {
	const q = typed.trim();
	if (!q) {
		return { ...(await firstScreen(player.steamId)), page: "" };
	}
	// Also finds a map outside the library, by its file name.
	const exact = await cardOf(q);
	if (exact) {
		return mapScreen(player, exact.name);
	}
	const { items } = await listMaps({ limit: LIST_MAX, q, sort: "played" });
	const hits = items.filter(({ name }) => hasPage(name));
	const [only] = hits;
	if (only && hits.length === 1) {
		return mapScreen(player, only.name);
	}
	return {
		rows:
			hits.length > 0
				? mapRows(hits)
				: [{ id: "", kind: "page", text: "All maps" }],
		site: SITE,
		text: [
			hits.length > 0
				? `${counted(hits.length, "map")} for "${q}", most played first.`
				: `No map found for "${q}".`,
		],
		title: `${TITLE} -> Search`,
	};
}

/* --------------------------------- one map -------------------------------- */

function recordText({ kind, player, value }: MapDetail["records"][number]) {
	const title = RECORD_TITLES[kind] ?? kind.replaceAll("-", " ");
	const best = kind.endsWith("-round") ? lengthText(value) : fullNumber(value);
	const by = player ? ` (${fitText(player.name || "a player", NAME_MAX)})` : "";
	return `${title}: ${best}${by}`;
}

function ownText({ canRate, minutesToRate, stars }: RatingStatus): string {
	if (stars !== null) {
		return `You gave it ${counted(stars, "star")}.`;
	}
	return canRate ? "You have not rated it yet." : playMore(minutesToRate, "it");
}

async function mapScreen(
	{ steamId }: MenuPlayer,
	name: string
): Promise<MenuScreen> {
	const detail = hasPage(name) ? await getMapDetail(name) : null;
	if (!detail) {
		throw notFound();
	}
	// Its rating too: the one in the detail can be a minute old.
	const status = await ratingStatus(detail.name, steamId);
	const site = `${SITE}/${detail.name}`;
	return {
		page: MAP_PAGE + detail.name,
		rows: [
			{
				id: RATE_PAGE + detail.name,
				kind: "page",
				off: !status.canRate,
				text: status.stars === null ? "Rate this map" : "Change your rating",
			},
		],
		site: site.length <= ID_MAX ? site : SITE,
		text: [
			`This map is ${ratedText(status)}.\n${ownText(status)}`,
			detail.records.map(recordText).join("\n"),
			`${MAP_MODE_LABEL[detail.mode]}, ${counted(detail.playersNow, "player")} on it now.`,
		],
		title: `${TITLE} -> ${detail.title}`,
	};
}

async function rateScreen(
	{ steamId }: MenuPlayer,
	name: string
): Promise<MenuScreen> {
	const map = await cardOf(name);
	if (!map) {
		throw notFound();
	}
	const status = await ratingStatus(map.name, steamId);
	return {
		rows: STARS.map(([stars, text]) => ({
			id: RATE_ACTION + stars,
			kind: "act",
			off: !status.canRate,
			text,
		})),
		text: [`How good is ${map.title}?`, ownText(status)],
		title: `${TITLE} -> Rate`,
	};
}

/* ---------------------------------- rate ---------------------------------- */

/**
 * The same rules as `!rate` (the `maps.rate` event): official servers only,
 * enough play on the map, and one shared count per minute.
 */
async function rate(
	{ steamId, userId }: MenuPlayer,
	{ action, page }: MenuAct
): Promise<{ message: string; page: string }> {
	const stars = Number(RATE_RE.exec(action)?.[1]);
	const map = page.startsWith(RATE_PAGE)
		? await cardOf(page.slice(RATE_PAGE.length))
		: null;
	if (!(stars && map)) {
		throw notFound("That is no longer there.");
	}
	const visit = await visitOf(steamId);
	const server = visit
		? await GameServerModel.findById(visit.serverId).select("trust").lean()
		: null;
	if (server?.trust !== "official") {
		throw forbiddenError("Map ratings only count on official Titan servers.");
	}
	const result = await withTransaction(async (session) => {
		const at = new Date();
		const count = await bumpMinuteCount(`p:${steamId}:${mapsRate.type}`, at, {
			session,
		});
		if (count > RATES_PER_MINUTE) {
			throw tooManyRequests(
				"You rated a lot of maps just now. Try again in a minute."
			);
		}
		const rated = await rateMap(
			{ at, map: map.name, source: "game", stars, steamId, userId },
			session
		);
		if (rated.outcome !== "rated") {
			throw new HttpError(
				403,
				"TOO_EARLY",
				playMore(rated.minutesToRate, map.title)
			);
		}
		return rated;
	});
	return {
		message: `Thanks. ${map.title} is ${ratedText(result)}.`,
		page: MAP_PAGE + map.name,
	};
}

export const mapsMenu: PlayerMenu = {
	act: rate,
	finds: true,
	screen: (player, page) => {
		if (page === "") {
			return firstScreen(player.steamId);
		}
		if (page.startsWith(FIND_PAGE)) {
			return findScreen(player, page.slice(FIND_PAGE.length));
		}
		if (page.startsWith(MAP_PAGE)) {
			return mapScreen(player, page.slice(MAP_PAGE.length));
		}
		if (page.startsWith(RATE_PAGE)) {
			return rateScreen(player, page.slice(RATE_PAGE.length));
		}
		return Promise.reject(notFound());
	},
};
