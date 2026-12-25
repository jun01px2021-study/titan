import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { GiveawayDetailView } from "@/components/casino/giveaway-detail";
import type { GiveawayDetail } from "@/components/casino/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";
import { GIVEAWAY_ID_RE, giveawaySeo } from "@/lib/og/giveaway-model";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ id: string }>;
}

/** The giveaway of the address; metadata and page share one API call. */
async function load(params: Props["params"]) {
	const { id } = await params;
	if (!GIVEAWAY_ID_RE.test(id)) {
		notFound();
	}
	const detail = await apiGetForPage<GiveawayDetail>(
		`/api/casino/giveaways/${id}`
	);
	return { detail, path: `/arcade/giveaways/${id}` };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { detail, path } = await load(params);
	return pageMetadata({
		...giveawaySeo(detail),
		// opengraph-image.tsx next to this page draws the giveaway's card.
		image: null,
		path,
	});
}

export default async function GiveawayPage({ params }: Props) {
	const { detail, path } = await load(params);
	return (
		<PageContainer className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Giveaways", path: "/arcade/giveaways" },
					{ name: giveawaySeo(detail).title, path },
				])}
			/>
			<GiveawayDetailView initial={detail} />
		</PageContainer>
	);
}
