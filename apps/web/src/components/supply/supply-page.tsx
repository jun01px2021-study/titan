import type { SupplyPage as SupplyAnswer } from "@hype/contracts/supply";

import { itemParam } from "@/components/items/share/shared-item";
import { SupplyMerchant } from "@/components/merchants/merchants";
import { apiGetOrNull } from "@/lib/api";

import { SupplyView } from "./supply-view";

/**
 * The Supply Store, for the page of each of its tabs
 * (config/supply-pages.ts): the view opens the tab of the address.
 */
export async function SupplyPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const [initial, query] = await Promise.all([
		apiGetOrNull<SupplyAnswer>("/api/commerce/supply").catch(() => null),
		searchParams,
	]);
	return (
		<>
			<SupplyMerchant />
			<SupplyView initial={initial ?? undefined} item={itemParam(query)} />
		</>
	);
}
