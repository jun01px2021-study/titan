"use client";

import type { PageResult } from "@hype/contracts/pagination";
import { type QueryKey, useInfiniteQuery } from "@tanstack/react-query";

import { nextPageParam, uniqueItems } from "@/components/site/infinite-list";
import { api } from "@/lib/api-client";

/** A numbered page; some endpoints do not say how many rows one holds. */
type NumberedPage<T> = Omit<PageResult<T>, "limit">;

type Query = Record<string, string | number | boolean | null | undefined>;

/**
 * An endless list on a server-rendered page (#873): the server sends the
 * first page for the URL's filters (`first`), and the next numbered pages of
 * the same endpoint load in the browser as the list end nears the screen.
 * Each row shows once (`key`) even if rows moved while the viewer scrolled.
 * Hand `list` to `InfiniteEnd`.
 */
export function useEndless<T, P extends NumberedPage<T> = PageResult<T>>({
	first,
	path,
	query,
	queryKey,
	key,
}: {
	/** The page the server rendered (any page number; usually 1). */
	first: P;
	/** The API path the server read `first` from. */
	path: string;
	/** The same filters the server sent, without the page. */
	query: Query;
	/** Names this list in the query cache; the filters are added to it. */
	queryKey: QueryKey;
	/** A row's id, so a row never shows twice. */
	key: (item: T) => string | number;
}) {
	const list = useInfiniteQuery({
		getNextPageParam: nextPageParam,
		initialData: { pageParams: [first.page], pages: [first] },
		initialPageParam: first.page,
		queryFn: ({ pageParam }) =>
			api.get<P>(path, { ...query, page: Number(pageParam) }),
		queryKey: [...queryKey, "endless", query, first.page],
	});
	const { pages } = list.data;
	return { items: uniqueItems<T>(pages, key), lastPage: pages.at(-1), list };
}
