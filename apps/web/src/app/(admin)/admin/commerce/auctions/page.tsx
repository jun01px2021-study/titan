import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { HouseAuctions } from "@/components/market/admin/house-auctions";
import { getFeatureFlags } from "@/lib/feature-flags";

export const metadata: Metadata = { title: "Titan auctions" };

/** /admin/commerce/auctions: items Titan puts up for bids (admin+, #244). */
export default async function HouseAuctionsAdminPage() {
	await requireAdminRole("admin", "/admin/commerce/auctions");
	const { houseAuctions } = await getFeatureFlags();
	if (!houseAuctions) {
		notFound();
	}
	return (
		<StaffPage
			description="Players bid credits. The highest bid at the end gets the item, and Titan keeps the credits."
			title="Titan auctions"
		>
			<HouseAuctions />
		</StaffPage>
	);
}
