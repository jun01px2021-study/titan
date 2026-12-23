// The filter a feed page or a link asks for (#1707). Apart from feed-tabs.ts,
// which every page loads through the menu: the kinds of post would come along.
import {
	type FeedChoice,
	feedChoiceKey,
	parseFeedChoice,
} from "@hype/contracts/feed-kinds";
import type { FeedTab } from "./feed-tabs";

/** What the pages that show a part of Recent filter by; null on every tab. */
const NARROWED: Partial<Record<FeedTab, FeedChoice>> = {
	following: parseFeedChoice({ from: "following" }),
	news: parseFeedChoice({ show: "news" }),
	players: parseFeedChoice({ show: "user" }),
};
export const narrowedChoice = (tab: FeedTab): FeedChoice | null =>
	NARROWED[tab] ?? null;

/** The filter an address carries; null when it carries none. */
export function linkedChoice(params: {
	get: (name: string) => string | null;
}): FeedChoice | null {
	const choice = parseFeedChoice({
		from: params.get("from"),
		hide: params.get("hide"),
		rarity: params.get("rarity"),
		show: params.get("show"),
	});
	return feedChoiceKey(choice) ? choice : null;
}
