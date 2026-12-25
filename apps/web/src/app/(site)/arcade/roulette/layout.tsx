import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { StaffTrialNote } from "@/components/casino/staff-trial-note";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { openOrStaffTrial } from "@/lib/staff-trial";

export default async function RouletteLayout({
	children,
}: {
	children: ReactNode;
}) {
	const trial = await openOrStaffTrial("roulette");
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
				{trial ? <StaffTrialNote /> : null}
				{children}
			</PageContainer>
		</ChanceGames>
	);
}
