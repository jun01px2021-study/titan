import { MyInventory } from "@/components/inventory/my-inventory";
import { inventorySeo } from "@/config/inventory-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(inventorySeo("group"));

export default function SpeedFavouritePage({
	searchParams,
}: {
	searchParams: Promise<{ category?: string }>;
}) {
	return <MyInventory mode="group" searchParams={searchParams} />;
}
