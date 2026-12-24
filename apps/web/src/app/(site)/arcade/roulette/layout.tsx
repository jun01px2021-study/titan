import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { getFeatureFlags } from "@/lib/feature-flags";

export default async function RouletteLayout({
	children,
}: {
	children: ReactNode;
}) {
	const { roulette } = await getFeatureFlags();
	if (!roulette) {
		notFound();
	}
	return (
		<ChanceGames>
			<PageContainer className="space-y-4">
				<PageHeader
					description="Put lucky coins on the board. One wheel spins for everybody at the table."
					title="Roulette"
				/>
				<CasinoSubNav
					links={[
						{ href: "/arcade/roulette", label: "Play" },
						{ href: "/arcade/roulette/history", label: "History" },
						{ href: "/arcade/roulette/fair", label: "Provably fair" },
					]}
				/>
				{children}
			</PageContainer>
		</ChanceGames>
	);
}
