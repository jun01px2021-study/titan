import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CoinflipView } from "@/components/coinflip/coinflip-view";
import type { CoinflipDetail } from "@/components/coinflip/types";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { PageThread } from "@/components/social/page-thread";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ number: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { number } = await params;
	return pageMetadata({
		description: `Coinflip #${number} in the Titan arcade: the players, their stakes and the result.`,
		path: `/arcade/coinflips/${number}`,
		title: `Coinflip #${number}`,
	});
}

export default async function CoinflipPage({ params }: Props) {
	const number = Number((await params).number);
	if (!(Number.isSafeInteger(number) && number > 0)) {
		notFound();
	}
	const cf = await apiGetForPage<CoinflipDetail>(
		`/api/coinflip/coinflips/${number}`
	);
	return (
		<PageContainer className="max-w-4xl">
			<BackLink href="/arcade/coinflips">Coinflips</BackLink>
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
