import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CoinflipView } from "@/components/coinflip/coinflip-view";
import type { CoinflipDetail } from "@/components/coinflip/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { PageThread } from "@/components/social/page-thread";
import { apiGetForPage } from "@/lib/api";
import { coinflipNumber, coinflipSeo } from "@/lib/og/coinflip-model";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ number: string }>;
}

/** The coinflip of the address; metadata and page share one API call. */
async function load(params: Props["params"]) {
	const number = coinflipNumber((await params).number);
	if (number === null) {
		notFound();
	}
	const cf = await apiGetForPage<CoinflipDetail>(
		`/api/coinflip/coinflips/${number}`
	);
	return { cf, number };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { cf, number } = await load(params);
	return pageMetadata({
		...coinflipSeo(cf),
		// opengraph-image.tsx next to this page draws the coinflip's card.
		image: null,
		path: `/arcade/coinflips/${number}`,
	});
}

export default async function CoinflipPage({ params }: Props) {
	const { cf, number } = await load(params);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Coinflips", path: "/arcade/coinflips" },
					{
						name: `Coinflip #${number}`,
						path: `/arcade/coinflips/${number}`,
					},
				])}
			/>
			<PageHeader title={`Coinflip #${number}`} />
			<CoinflipView initial={cf} number={number} />
			{cf ? (
				<div className="mt-4">
					<PageThread id={number} type="coinflip" />
				</div>
			) : null}
		</PageContainer>
	);
}
