import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export default function LotteryLayout({ children }: { children: ReactNode }) {
	return (
		<ChanceGames>
			<PageContainer className="space-y-4">
				<PageHeader
					description="Earn lucky coins on the servers and spend them on tickets. Drawn every Sunday."
					title="Lottery"
				/>
				<CasinoSubNav
					links={[
						{ href: "/arcade/lottery", label: "Current" },
						{
							href: "/arcade/lottery/history",
							label: "History",
							sections: ["lottery"],
						},
						{ href: "/arcade/lottery/fair", label: "Provably fair" },
					]}
				/>
				{children}
			</PageContainer>
		</ChanceGames>
	);
}
