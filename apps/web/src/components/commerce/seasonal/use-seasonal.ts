"use client";

import type { ShopSeasonal } from "@hype/contracts/shop-seasonal";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

/** Between two looks while an item whose time ran out is still listed. */
const ENDED_POLL_MS = 10_000;

/**
 * The Seasonal section (#312): what is on sale until a set moment. `onEnd`
 * takes the end of an item whose time ran out here and asks the server what
 * is on sale now.
 */
export function useSeasonal(initial?: ShopSeasonal) {
	const [ended, setEnded] = useState<string | null>(null);
	const query = useQuery({
		initialData: initial,
		queryFn: () => api.get<ShopSeasonal>("/api/commerce/shop/seasonal"),
		// Under ["commerce"]: a purchase refreshes it with the rest of the shop.
		queryKey: ["commerce", "shop", "seasonal"],
		// The answer at zero can still be the old one: look until it changes.
		refetchInterval: livePoll<ShopSeasonal>((data) =>
			ended !== null &&
			data?.items.some((item) => item.saleRules?.endsAt === ended)
				? ENDED_POLL_MS
				: false
		),
		retry: false,
	});
	const onEnd = (endsAt: string) => {
		setEnded(endsAt);
		query.refetch();
	};
	return { onEnd, query };
}
