/**
 * "Interested" on the website (#1922), the parts without a page: the lines
 * the panel shows and which notifications carry a Join button. Pure
 * (bun-tested).
 */
import type { InterestedState } from "@hype/contracts/interested";
import {
	INTERESTED_JOIN_PARAM,
	INTERESTED_MINUTES,
	INTERESTED_MS,
	INTERESTED_NEEDED,
	INTERESTED_NOTICE,
	type InterestedTarget,
	parseInterested,
} from "@hype/contracts/interested-limits";

import { countLabel } from "@/lib/format";

/** How often an open page asks who is interested. */
export const INTERESTED_POLL_MS = 15_000;
const MINUTE_MS = 60_000;

/** Enough players are interested: everybody got the notice. */
export const isEnough = (state: Pick<InterestedState, "count">): boolean =>
	state.count >= INTERESTED_NEEDED;

/** "3 of 5 interested". */
export function countLine(state: Pick<InterestedState, "count">): string {
	if (state.count === 0) {
		return "Nobody is interested yet";
	}
	return isEnough(state)
		? `${state.count} interested`
		: `${state.count} of ${INTERESTED_NEEDED} interested`;
}

/** How it works before the press, and what happens next after it. */
export function helpLine(
	state: Pick<InterestedState, "count" | "mine" | "until">,
	now: number
): string {
	if (!(state.mine && state.until)) {
		return isEnough(state)
			? "Enough players for a game. Press Interested to join them."
			: `At ${INTERESTED_NEEDED} players, all of you get a notice with a Join button.`;
	}
	const left = Math.ceil((new Date(state.until).getTime() - now) / MINUTE_MS);
	const minutes = Math.min(INTERESTED_MINUTES, Math.max(1, left));
	const ends = `Ends in ${countLabel(minutes, "minute")}, or when you join or leave a server.`;
	return isEnough(state)
		? ends
		: `You get a notice at ${INTERESTED_NEEDED} players. ${ends}`;
}

/** The players the list does not name. */
export function unnamedLine({
	count,
	hidden,
	people,
}: Pick<InterestedState, "count" | "hidden" | "people">): string | null {
	const more = count - hidden - people.length;
	const parts = [
		more > 0 ? `${more} more` : null,
		hidden > 0 ? countLabel(hidden, "private profile") : null,
	].filter(Boolean);
	return parts.length > 0 ? `And ${parts.join(" and ")}.` : null;
}

interface Notice {
	createdAt: string;
	href: string | null;
	type: string;
}

/** What an "Enough players" notification is about, else null. */
export function noticeTarget({
	href,
	type,
}: Pick<Notice, "href" | "type">): InterestedTarget | null {
	if (type !== INTERESTED_NOTICE) {
		return null;
	}
	const query = new URLSearchParams(href?.split("?")[1]);
	return parseInterested(query.get(INTERESTED_JOIN_PARAM) ?? "");
}

/** An hour later the others are gone: the row is plain history. */
export const isFresh = (
	{ createdAt }: Pick<Notice, "createdAt">,
	now: number
): boolean => now - new Date(createdAt).getTime() < INTERESTED_MS;

/** The playlist a Join link opens the Play page on, else null. */
export function joinedPlaylist(param: string | null): string | null {
	const target = parseInterested(param ?? "");
	return target?.kind === "mode" ? target.playlist : null;
}
