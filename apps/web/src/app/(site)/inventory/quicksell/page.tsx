import { MyInventory } from "@/components/inventory/my-inventory";
import { inventorySeo } from "@/config/inventory-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(inventorySeo("sell"));

export default function QuicksellPage({
	searchParams,
}: {
	searchParams: Promise<{ category?: string }>;
}) {
	return <MyInventory mode="sell" searchParams={searchParams} />;
}
