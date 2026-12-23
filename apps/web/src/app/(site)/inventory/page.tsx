import { MyInventory } from "@/components/inventory/my-inventory";
import { inventorySeo } from "@/config/inventory-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(inventorySeo("inspect"));

export default function InventoryPage({
	searchParams,
}: {
	searchParams: Promise<{ category?: string }>;
}) {
	return <MyInventory mode="inspect" searchParams={searchParams} />;
}
