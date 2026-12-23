import { SupplyPage } from "@/components/supply/supply-page";
import { supplySeo } from "@/config/supply-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(supplySeo("exclusives"));

export default function SupplyExclusivesPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	return <SupplyPage searchParams={searchParams} />;
}
