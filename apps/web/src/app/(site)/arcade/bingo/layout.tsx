import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { getFeatureFlags } from "@/lib/feature-flags";

export default async function BingoLayout({
	children,
}: {
	children: ReactNode;
}) {
	const { bingo } = await getFeatureFlags();
	if (!bingo) {
		notFound();
	}
	return (
		<ChanceGames>
			<PageContainer className="space-y-4">
				<PageHeader
					description="A shared draw every half hour. Your first card is always free."
					title="Bingo"
				/>
				<CasinoSubNav
					links={[
						{ href: "/arcade/bingo", label: "Play" },
						{ href: "/arcade/bingo/history", label: "History" },
						{ href: "/arcade/bingo/fair", label: "Provably fair" },
					]}
				/>
				{children}
			</PageContainer>
		</ChanceGames>
	);
}
