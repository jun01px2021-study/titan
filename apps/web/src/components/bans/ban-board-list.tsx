"use client";

import type { PublicBan, PublicBanPage } from "@hype/contracts/public-bans";
import { searchWords } from "@hype/contracts/search-words";

import { InfiniteEnd } from "@/components/site/infinite-list";
import { useEndless } from "@/components/site/use-endless";
import {
	type BanBoardView,
	banBoardPageHref,
	banBoardQuery,
	banNoun,
} from "@/lib/ban-board";

import { BanList } from "./ban-list";

/**
 * The Ban Board's list (titantf/titan#433): the server renders the first
 * page, the next pages load as the list end nears the screen.
 */
export function BanBoardList({
	first,
	now,
	view,
}: {
	first: PublicBanPage;
	/** The render time, for "Ends" or "Ended". */
	now: number;
	view: BanBoardView;
}) {
	const { items, lastPage, list } = useEndless<PublicBan, PublicBanPage>({
		first,
		key: (ban) => ban.id,
		path: "/api/core/bans",
		query: { ...banBoardQuery(view), page: undefined },
		queryKey: ["bans", "board"],
	});
	const next =
		lastPage && lastPage.page < lastPage.pages
			? banBoardPageHref(view, lastPage.page + 1)
			: undefined;
	return (
		<>
			<BanList bans={items} now={now} words={searchWords(view.q)} />
			<InfiniteEnd
				count={items.length}
				nextHref={next}
				noun={banNoun(view.type)[1]}
				query={list}
				skeletonClassName="h-28 rounded-lg md:h-14"
			/>
		</>
	);
}
