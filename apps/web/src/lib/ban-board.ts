// The public Ban Board (titantf/titan#433), pure parts: what the address
// asks for (status, search, player, page), the links that keep it, and how a
// ban's length and reach read. The page is app/(site)/bans/page.tsx, the
// rows components/bans/.
import { type ListOption, pickFilter } from "@hype/contracts/list-options";
import { MAX_PAGE } from "@hype/contracts/pagination";
import type {
	PublicBan,
	PublicBanFilter,
	PublicBanStatus,
} from "@hype/contracts/public-bans";
import { SEARCH_QUERY_MAX } from "@hype/contracts/search-words";

import { listHref, type PageSearchParams, paramOf } from "./search-query";

export const BAN_BOARD_PATH = "/bans";

/** Bans on one page of the board. */
export const BAN_BOARD_PAGE_SIZE = 25;

/** The status filter's choices; "All bans" clears it. */
export const BAN_STATUS_OPTIONS: readonly ListOption<PublicBanStatus>[] = [
	{ label: "Active", value: "active" },
	{ label: "Expired", value: "expired" },
	{ label: "Lifted", value: "lifted" },
];

const STEAMID64_RE = /^\d{17}$/u;

/** What the board shows: the filters as the address has them, checked. */
export interface BanBoardView {
	page: number;
	q: string;
	status: PublicBanFilter;
	/** A SteamID64, or "" for every player. */
	steamId: string;
}

/**
 * The board the address asks for. An unknown status, a malformed SteamID64
 * or a bad page falls back to the plain board, so an old or edited link
 * never breaks the page.
 */
export function banBoardView(params: PageSearchParams): BanBoardView {
	const steamId = paramOf(params, "steamId").trim();
	const page = Number.parseInt(paramOf(params, "page"), 10);
	return {
		page: Number.isFinite(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1,
		q: paramOf(params, "q").trim().slice(0, SEARCH_QUERY_MAX),
		status: pickFilter(paramOf(params, "status"), BAN_STATUS_OPTIONS) ?? "all",
		steamId: STEAMID64_RE.test(steamId) ? steamId : "",
	};
}

/** The URL params of a view; the defaults are left out. */
export function banBoardParams(
	view: Partial<BanBoardView>
): Record<string, string | undefined> {
	return {
		page: view.page && view.page > 1 ? String(view.page) : undefined,
		q: view.q || undefined,
		status: view.status && view.status !== "all" ? view.status : undefined,
		steamId: view.steamId || undefined,
	};
}

/** The API query of a view (GET /api/core/bans). */
export function banBoardQuery(view: BanBoardView) {
	return {
		...banBoardParams(view),
		limit: BAN_BOARD_PAGE_SIZE,
		page: view.page,
	};
}

/** A link to the board with the given filters (first page). */
export const banBoardHref = (view: Partial<BanBoardView> = {}) =>
	listHref(BAN_BOARD_PATH, banBoardParams({ ...view, page: 1 }));

/** A numbered page of a view, so "Load more" works without script. */
export const banBoardPageHref = (view: BanBoardView, page: number) =>
	listHref(BAN_BOARD_PATH, banBoardParams({ ...view, page }));

/** The board narrowed to one player (the profile's "See all" link). */
export const playerBansHref = (steamId: string) => banBoardHref({ steamId });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const units = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * How long a timed ban runs, rounded to the unit that reads best: "30
 * minutes", "12 hours", "7 days", "26 weeks", "2 years". Null for a
 * permanent ban or dates that do not make sense.
 */
export function banDurationLabel(
	ban: Pick<PublicBan, "createdAt" | "expiresAt" | "permanent">
): string | null {
	if (ban.permanent || !ban.expiresAt) {
		return null;
	}
	const ms = Date.parse(ban.expiresAt) - Date.parse(ban.createdAt);
	if (!Number.isFinite(ms) || ms <= 0) {
		return null;
	}
	if (ms < HOUR) {
		return units(Math.max(1, Math.round(ms / MINUTE)), "minute");
	}
	if (ms < 2 * DAY) {
		return units(Math.round(ms / HOUR), "hour");
	}
	const days = Math.round(ms / DAY);
	if (days < 28) {
		return units(days, "day");
	}
	if (days < 365) {
		return days % 7 === 0 ? units(days / 7, "week") : units(days, "day");
	}
	return days % 365 === 0 ? units(days / 365, "year") : units(days, "day");
}

/** Whether a timed ban's end lies before `now` ("Ended" rather than "Ends"). */
export const banHasEnded = (
	ban: Pick<PublicBan, "expiresAt">,
	now: number = Date.now()
): boolean => Boolean(ban.expiresAt && Date.parse(ban.expiresAt) <= now);

/** Where a ban applies: "All servers", or the servers and modes it names. */
export const banWhereLabel = (
	ban: Pick<PublicBan, "allServers" | "servers">
) =>
	ban.allServers || ban.servers.length === 0
		? "All servers"
		: ban.servers.join(", ");
