import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { CoinflipLobbyView } from "@/components/coinflip/coinflip-lobby";
import { COINFLIP_LINKS } from "@/components/coinflip/nav";
import type { CoinflipLobby } from "@/components/coinflip/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetOrNull } from "@/lib/api";
import { type PageSearchParams, searchQueryOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Titan's 1v1 coinflips for lucky coins, on red or blue. Both players put in the same, the winner gets it all, and every flip can be checked for fairness.",
	path: "/arcade/coinflips",
	title: "Coinflips",
});

const HASH = /^[a-f0-9]{64}$/i;

export default async function CoinflipsPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	// Legacy deep links: coinflips?id=N, ?history, ?fair=<hash>.
	const params = await searchParams;
	const id = Number(params.id);
	if (Number.isSafeInteger(id) && id > 0) {
		redirect(`/arcade/coinflips/${id}` as Route);
	}
	if (params.history !== undefined) {
		redirect("/arcade/coinflips/history" as Route);
	}
	if (typeof params.fair === "string" && HASH.test(params.fair)) {
		redirect(`/arcade/coinflips/fair?hash=${params.fair}` as Route);
	}
	const lobby = await apiGetOrNull<CoinflipLobby>(
		"/api/coinflip/coinflips"
	).catch(() => null);
	return (
		<PageContainer className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Coinflips", path: "/arcade/coinflips" },
				])}
			/>
			<PageHeader
				description="A 50/50 flip between two players for lucky coins, on red or blue. Provably fair."
				title="Coinflips"
			/>
			<CasinoSubNav links={COINFLIP_LINKS} />
			<CoinflipLobbyView initial={lobby} query={searchQueryOf(params)} />
		</PageContainer>
	);
}
