import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { StaffTrialNote } from "@/components/casino/staff-trial-note";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { openOrStaffTrial } from "@/lib/staff-trial";

export default async function BlackjackLayout({
	children,
}: {
	children: ReactNode;
}) {
	const trial = await openOrStaffTrial("blackjack");
	return (
		<ChanceGames>
			<PageContainer className="space-y-4">
				<PageHeader
					description="Get closer to 21 than the dealer. Up to seven players share a table."
					title="Blackjack"
				/>
				<CasinoSubNav
					links={[
						{ href: "/arcade/blackjack", label: "Play" },
						{ href: "/arcade/blackjack/history", label: "History" },
						{ href: "/arcade/blackjack/fair", label: "Provably fair" },
					]}
				/>
				{trial ? <StaffTrialNote /> : null}
				{children}
			</PageContainer>
		</ChanceGames>
	);
}
