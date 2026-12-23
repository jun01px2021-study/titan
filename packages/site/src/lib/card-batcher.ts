import {
	PAGE_CARDS_MAX,
	type PageCard,
	type PageTarget,
	pageKey,
} from "@hype/contracts/page-mentions";

interface Batch {
	cards: Promise<Map<string, PageCard>>;
	keys: Set<string>;
}

/**
 * Reads the cards of mentioned pages (#1757) together: every page asked for
 * within `waitMs` goes in one request, so a page of posts asks once.
 */
export function cardBatcher(
	load: (keys: string[]) => Promise<PageCard[]>,
	waitMs = 20
): (page: PageTarget) => Promise<PageCard> {
	let open: Batch | null = null;
	const start = (): Batch => {
		const keys = new Set<string>();
		const read = async () => {
			await new Promise((resolve) => setTimeout(resolve, waitMs));
			if (open?.keys === keys) {
				open = null;
			}
			const cards = await load([...keys]);
			return new Map(cards.map((card) => [pageKey(card), card]));
		};
		return { cards: read(), keys };
	};
	return async ({ kind, ref }) => {
		if (!open || open.keys.size >= PAGE_CARDS_MAX) {
			open = start();
		}
		const key = pageKey({ kind, ref });
		open.keys.add(key);
		const cards = await open.cards;
		return cards.get(key) ?? { kind, ref, state: "gone" };
	};
}
