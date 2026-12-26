"use client";

import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useQuery } from "@tanstack/react-query";
import { QueryView } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { SAMPLE_GIFT_SHOP } from "./commerce-sample";
import { GemBuy } from "./gem-buy";
import { GIFTS_KEY } from "./hooks";
import { ItemCard } from "./item-card";
import { ITEM_TILES } from "./item-tiles";
import type { GiftShop } from "./types";

/** /bank Cheat Codes tab (the old Supply Store "Cheat Codes" link): bought with gems, used in game. */
export function CheatCodeGrid() {
	const { data, error, refetch } = useQuery({
		queryFn: () => api.get<GiftShop>("/api/commerce/gifts"),
		queryKey: GIFTS_KEY,
	});
	return (
		<QueryView
			data={data}
			empty={
				<Empty className="border border-dashed">
					<EmptyHeader>
						<EmptyTitle>No cheat codes</EmptyTitle>
						<EmptyDescription>Check back later.</EmptyDescription>
					</EmptyHeader>
				</Empty>
			}
			error={error}
			errorTitle="Couldn't load cheat codes"
			isEmpty={(shop) => shop.cheatcodes.length === 0}
			label="Loading cheat codes"
			onRetry={() => refetch()}
			sample={SAMPLE_GIFT_SHOP}
		>
			{(shop) => (
				<div className="space-y-3">
					<p className="text-muted-foreground text-sm">
						A cheat code switches on a fun effect for a while when you use it in
						game from your inventory. Personal codes change only how you look or
						sound; shared codes give everyone on the server the same effect.
					</p>
					<div className={ITEM_TILES}>
						{shop.cheatcodes.map((item) => (
							<ItemCard
								footer={
									<GemBuy
										item={item}
										onBought={(name) =>
											toast.success(`${name} added to your inventory`, {
												description: "Use this in game from your inventory.",
											})
										}
										path="/api/commerce/cheatcodes/buy"
										price={item.price}
									/>
								}
								item={item}
								key={item.id}
							/>
						))}
					</div>
				</div>
			)}
		</QueryView>
	);
}
