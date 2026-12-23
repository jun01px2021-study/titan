import { MyInventory } from "@/components/inventory/my-inventory";
import { inventorySeo } from "@/config/inventory-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(inventorySeo("favourite"));

export default function QuickFavouritePage({
	searchParams,
}: {
	searchParams: Promise<{ category?: string }>;
}) {
	return <MyInventory mode="favourite" searchParams={searchParams} />;
}
