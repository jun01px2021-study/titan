"use client";

// "Show fewer like this" in a post's menu (#1707): switches the post's kind
// off in the home feed's filter. The posts already read stay where they are,
// less that kind, so the reader keeps their place.
import {
	feedChoiceKey,
	feedKindLabel,
	switchKinds,
} from "@hype/contracts/feed-kinds";
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { toast } from "@/lib/toast";
import { feedKey } from "./feed-tabs";
import type { FeedPage, FeedPost } from "./types";
import type { FeedFilterState } from "./use-feed-filter";

export type HideKind = (kind: string) => void;

const HideKindContext = createContext<HideKind | null>(null);
export const HideKindProvider = HideKindContext.Provider;

/** Hides a kind of post here; null in a feed without a filter. */
export const useHideKind = () => useContext(HideKindContext);

/** The pages without the posts of one kind. */
export function withoutKind(
	data: InfiniteData<FeedPage>,
	kind: string
): InfiniteData<FeedPage> {
	const other = (post: FeedPost) => post.kind !== kind;
	return {
		...data,
		pages: data.pages.map((page) => ({
			...page,
			items: page.items.filter(other),
			pinned: page.pinned?.filter(other),
		})),
	};
}

export function useHideInFeed(scope: string, filter: FeedFilterState) {
	const queryClient = useQueryClient();
	return (kind: string) => {
		const next = switchKinds(filter.choice, [kind], false);
		const shown = queryClient.getQueryData<InfiniteData<FeedPage>>(
			feedKey("all", scope, filter.queryKey)
		);
		if (shown) {
			queryClient.setQueryData(
				feedKey("all", scope, feedChoiceKey(next)),
				withoutKind(shown, kind)
			);
		}
		const undo = filter.change(next);
		toast(`Hidden from your feed: ${feedKindLabel(kind)}`, {
			action: { label: "Undo", onClick: undo },
		});
	};
}
