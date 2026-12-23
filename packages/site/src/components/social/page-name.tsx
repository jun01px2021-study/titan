"use client";

import type { PageCardsResponse } from "@hype/contracts/page-mention-schemas";
import {
	PAGE_KINDS,
	type PageKind,
	type PageTarget,
	pageKey,
} from "@hype/contracts/page-mentions";
import { useQuery } from "@tanstack/react-query";
import {
	GiftIcon,
	type LucideIcon,
	ScrollTextIcon,
	ShoppingBagIcon,
	StoreIcon,
} from "lucide-react";

import { useIsSample } from "@/components/site/skullet";
import { api } from "@/lib/api-client";
import { cardBatcher } from "@/lib/card-batcher";

/** The icon of each kind of page, in pills, cards and pickers (#1757). */
export const PAGE_ICONS: Readonly<Record<PageKind, LucideIcon>> = {
	contract: ScrollTextIcon,
	giveaway: GiftIcon,
	listing: StoreIcon,
	shop: ShoppingBagIcon,
};

const readCard = cardBatcher(
	async (keys) =>
		(
			await api.get<PageCardsResponse>("/api/social/page-cards", {
				pages: keys.join(","),
			})
		).cards
);

/** What a page's card shows this reader; the pages on screen ask together. */
export function usePageCard(page: PageTarget) {
	const sample = useIsSample();
	return useQuery({
		enabled: !sample,
		queryFn: () => readCard(page),
		queryKey: ["page-card", pageKey(page)],
		retry: 1,
		staleTime: 30_000,
	});
}

/** The words of a pill: the page's name, or its kind until that is known. */
export function PageName({ page }: { page: PageTarget }) {
	const { data } = usePageCard(page);
	const Icon = PAGE_ICONS[page.kind];
	let name = PAGE_KINDS[page.kind].label;
	if (data?.state === "shown") {
		name = data.title;
	} else if (data?.state === "gone") {
		name = "Not available";
	}
	return (
		<>
			<Icon aria-hidden="true" className="page-icon" />
			{name}
		</>
	);
}
