import { ApplyRoute } from "@/components/apply/apply-route";
import { APPLY_PAGES } from "@/config/apply-pages";
import type { PageSearchParams } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
	...APPLY_PAGES["card-designer"],
	noindex: true,
});

export default function ApplyCardDesignerPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <ApplyRoute position="card-designer" searchParams={searchParams} />;
}
