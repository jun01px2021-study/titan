/*
 * What a player has not read in a thread yet (#1231): the count on the thread
 * cards, and finding the first new reply of a long thread. Plain functions
 * (unit-tested).
 */
import type { CommentsData } from "./comments-query";
import { flatReplies } from "./reply-view";

const MOST = 99;

/** "1 new reply", "12 new replies", "99+ new replies". */
export function newRepliesText(count: number): string {
	const shown = count > MOST ? `${MOST}+` : String(count);
	return `${shown} new ${count === 1 ? "reply" : "replies"}`;
}

/** The part of the endless list of replies that finding one needs. */
export interface LoadedReplies {
	data: { pages: readonly CommentsData[] } | undefined;
	hasNextPage: boolean;
	isError: boolean;
}

/** Pages of replies loaded to reach one; further down its own page opens. */
export const SEEK_PAGES = 4;

const holds = ({ data }: LoadedReplies, id: string) =>
	Boolean(
		data?.pages.some((page) => flatReplies(page.items).some((c) => c.id === id))
	);

/** Load pages until reply `id` is there; false: it is too far, or gone. */
export async function loadUntil(
	id: string,
	now: LoadedReplies,
	more: () => Promise<LoadedReplies>,
	left = SEEK_PAGES
): Promise<boolean> {
	if (holds(now, id)) {
		return true;
	}
	if (now.isError || !now.hasNextPage || left === 0) {
		return false;
	}
	const next = await more();
	return loadUntil(id, next, more, left - 1);
}
