import { MyInventory } from "@/components/inventory/my-inventory";
import { inventorySeo } from "@/config/inventory-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(inventorySeo("delete"));

export default function QuickDeletePage({
	searchParams,
}: {
	searchParams: Promise<{ category?: string }>;
}) {
	return <MyInventory mode="delete" searchParams={searchParams} />;
}
