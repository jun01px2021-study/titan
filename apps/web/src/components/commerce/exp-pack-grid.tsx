"use client";

import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useQuery } from "@tanstack/react-query";
import { usePurchaseMoment } from "@/components/core/micro/purchase-moment";
import { itemNow } from "@/components/inventory/item-now";
import { QueryView } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { SAMPLE_GIFT_SHOP } from "./commerce-sample";
import { GemBuy } from "./gem-buy";
import { GIFTS_KEY } from "./hooks";
import { ItemCard } from "./item-card";
import { ITEM_TILES } from "./item-tiles";
import type { GiftShop } from "./types";

/** gems.php EXP Packs tab (buy_exppack.php). */
export function ExpPackGrid() {
	const moment = usePurchaseMoment();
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
						<EmptyTitle>No EXP packs</EmptyTitle>
						<EmptyDescription>Check back later.</EmptyDescription>
					</EmptyHeader>
				</Empty>
			}
			error={error}
			errorTitle="Couldn't load EXP packs"
			isEmpty={(shop) => shop.exppacks.length === 0}
			label="Loading EXP packs"
			onRetry={() => refetch()}
			sample={SAMPLE_GIFT_SHOP}
		>
			{(shop) => (
				<div className={ITEM_TILES}>
					{moment.layer}
					{/* On sale (#311) the card shows the % OFF ribbon (ItemCard)
					    and the button the sale price, the full price struck through. */}
					{shop.exppacks.map((item) => (
						<ItemCard
							footer={
								<GemBuy
									item={item}
									onBought={(name, from) => {
										moment.celebrate({ from, label: `Bought: ${name}` });
										toast.success(`${name} added to your inventory`, {
											action: {
												label: "Use now",
												onClick: () =>
													itemNow({ itemId: item.id, want: "now" }),
											},
										});
									}}
									path="/api/commerce/exppacks/buy"
									price={item.salePrice}
									was={item.price}
								/>
							}
							item={item}
							key={item.id}
						/>
					))}
				</div>
			)}
		</QueryView>
	);
}
