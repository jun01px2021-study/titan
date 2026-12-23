import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
	OUTPOST_HREF,
	outpostSeo,
	outpostTradeHref,
} from "@/config/outpost-pages";
import { isTradeId } from "@/lib/clean-addresses";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id } = await params;
	return pageMetadata({
		...outpostSeo("open"),
		// Trades close within days: search results would go stale.
		noindex: true,
		path: outpostTradeHref(id),
		title: "A trade on the Outpost",
	});
}

/** One trade. Drawn by the layout; an address that names none opens the lists. */
export default async function OutpostTradePage({ params }: Props) {
	const { id } = await params;
	if (!isTradeId(id)) {
		redirect(OUTPOST_HREF);
	}
	return null;
}
