/*
 * The viewer's own like, kept wherever the post or comment is shown (#1930).
 * Lists are drawn again from the query cache on the way back to them, so a like
 * has to be in there and not only in the button. One helper for all of them: it
 * finds the post or comment by its id in every cached list, whatever the
 * list's shape is.
 *
 * Three places know about likes:
 * - the lists (feed, profile, guild, comments, forum threads);
 * - the live counts (use-live-counts.ts, #1567), which have the number but not
 *   whose like it is. They win over a list's number on screen, so both are
 *   changed together;
 * - pages the server drew (a post's page, a comment's page, a blog post). The
 *   router keeps them as they were and draws them again on Back. `useOwnLikes`
 *   puts the like back into them.
 */
import {
	type Query,
	type QueryClient,
	useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";

import { changeKnownCounts } from "./known-counts";

export interface Likes {
	count: number;
	liked: boolean;
}

/** What is liked. */
export interface LikeOf {
	/** The post's author likes a comment: its "Liked by the author" mark. */
	asPostAuthor?: boolean;
	id: string;
}

interface OwnLike extends Likes {
	asPostAuthor?: boolean;
}

/** A post or a comment, as every list has them. */
interface Likeable {
	id: string;
	likeCount?: number;
	liked: boolean;
	likedByPostAuthor?: boolean;
	/** A forum reply's name for the count. */
	likes?: number;
}

type Change = (item: Likeable) => Likeable;

/** The first word of the query keys that hold posts or comments. */
const LISTS: ReadonlySet<unknown> = new Set(["forum", "guilds", "social"]);

const OWN_LIKE_KEY = ["social", "own-like"] as const;
const ownLikeKey = (id: string) => [...OWN_LIKE_KEY, id] as const;
/** As long as someone may take to go back to a page the router still has. */
const OWN_LIKE_MS = 30 * 60_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const isLikeable = (value: unknown): value is Likeable =>
	isRecord(value) &&
	typeof value.id === "string" &&
	typeof value.liked === "boolean" &&
	(typeof value.likeCount === "number" || typeof value.likes === "number");

const countOf = (item: Likeable) => item.likeCount ?? item.likes ?? 0;

function withLikes(item: Likeable, likes: OwnLike): Likeable {
	const next = { ...item, liked: likes.liked };
	if (item.likeCount === undefined) {
		next.likes = likes.count;
	} else {
		next.likeCount = likes.count;
	}
	if (likes.asPostAuthor) {
		next.likedByPostAuthor = likes.liked;
	}
	return next;
}

/** The count after a like or an unlike. */
export const countAfter = (count: number, liked: boolean) =>
	Math.max(0, count + (liked ? 1 : -1));

/** `data` with its posts and comments changed; the very same if none was. */
function changeLikeables(data: unknown, change: Change): unknown {
	if (Array.isArray(data)) {
		const next = data.map((entry) => changeLikeables(entry, change));
		return next.some((entry, i) => entry !== data[i]) ? next : data;
	}
	if (!isRecord(data)) {
		return data;
	}
	const changed = Object.entries(data).flatMap(([key, entry]) => {
		const next = changeLikeables(entry, change);
		return next === entry ? [] : [[key, next] as const];
	});
	const next =
		changed.length > 0 ? { ...data, ...Object.fromEntries(changed) } : data;
	return isLikeable(next) ? change(next) : next;
}

/** Changes `id` in one list. The list stays as old, and as stale, as it was. */
function changeInList(
	client: QueryClient,
	{ queryKey, state }: Query,
	id: string,
	change: Change
) {
	const next = changeLikeables(state.data, (item) =>
		item.id === id ? change(item) : item
	);
	if (next !== state.data) {
		client.setQueryData(queryKey, next, {
			updatedAt: state.isInvalidated ? 0 : state.dataUpdatedAt,
		});
	}
}

const listsOf = (client: QueryClient) =>
	client
		.getQueryCache()
		.findAll({ predicate: ({ queryKey }) => LISTS.has(queryKey[0]) });

function keepOwnLike(
	client: QueryClient,
	{ asPostAuthor, id }: LikeOf,
	{ count, liked }: Likes
) {
	client.setQueryDefaults(OWN_LIKE_KEY, { gcTime: OWN_LIKE_MS });
	client.setQueryData<OwnLike>(ownLikeKey(id), { asPostAuthor, count, liked });
}

/**
 * Shows a like or an unlike everywhere at once, before the server has it.
 * `likes` is what the pressed button shows now. After a failed save, call it
 * with what the button showed before: it puts every place back.
 */
export function showLike(client: QueryClient, of: LikeOf, likes: Likes) {
	const { liked } = likes;
	for (const list of listsOf(client)) {
		changeInList(client, list, of.id, (item) =>
			item.liked === liked
				? item
				: withLikes(item, {
						asPostAuthor: of.asPostAuthor,
						count: countAfter(countOf(item), liked),
						liked,
					})
		);
	}
	changeKnownCounts(client, [of.id], (old) => ({
		...old,
		likeCount: countAfter(old.likeCount, liked),
	}));
	keepOwnLike(client, of, likes);
}

/**
 * The like is saved: `likes` is the server's word. A list that was being read
 * meanwhile may still answer with the state from before; it gets the like as
 * soon as it has.
 */
export function saveLike(client: QueryClient, of: LikeOf, likes: Likes) {
	const change: Change = (item) =>
		withLikes(item, { ...likes, asPostAuthor: of.asPostAuthor });
	const lists = listsOf(client);
	for (const list of lists) {
		changeInList(client, list, of.id, change);
	}
	changeKnownCounts(client, [of.id], (old) => ({
		...old,
		likeCount: likes.count,
	}));
	keepOwnLike(client, of, likes);

	const reading = new Set(
		lists.filter(({ state }) => state.fetchStatus === "fetching")
	);
	if (reading.size === 0) {
		return;
	}
	const stop = client.getQueryCache().subscribe(({ query, type }) => {
		const done = type === "removed" || query.state.fetchStatus !== "fetching";
		if (!(done && reading.delete(query))) {
			return;
		}
		if (reading.size === 0) {
			stop();
		}
		if (type !== "removed") {
			changeInList(client, query, of.id, change);
		}
	});
}

/**
 * What the server sent with a page, with the likes the viewer has changed
 * since. Where it already says the same, its own count stays.
 */
export const withOwnLikes = <T>(client: QueryClient, sent: T): T =>
	changeLikeables(sent, (item) => {
		const own = client.getQueryData<OwnLike>(ownLikeKey(item.id));
		return own && own.liked !== item.liked ? withLikes(item, own) : item;
	}) as T;

/**
 * `withOwnLikes` for a page the server draws, or the first page it hands to a
 * list. On a page's first load there are none, so it is the server's HTML.
 */
export function useOwnLikes<T>(sent: T): T {
	const client = useQueryClient();
	return useMemo(() => withOwnLikes(client, sent), [client, sent]);
}
