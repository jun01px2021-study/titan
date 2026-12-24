import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { getFeatureFlags } from "@/lib/feature-flags";

export default async function CrashLayout({
	children,
}: {
	children: ReactNode;
}) {
	const { crash } = await getFeatureFlags();
	if (!crash) {
		notFound();
	}
	return (
		<ChanceGames>
			<PageContainer className="space-y-4">
				<PageHeader
					description="Bet lucky coins and watch the multiplier climb. Cash out before it crashes."
					title="Crash"
				/>
				<CasinoSubNav
					links={[
						{ href: "/arcade/crash", label: "Play" },
						{ href: "/arcade/crash/history", label: "History" },
						{ href: "/arcade/crash/fair", label: "Provably fair" },
					]}
				/>
				{children}
			</PageContainer>
		</ChanceGames>
	);
}
