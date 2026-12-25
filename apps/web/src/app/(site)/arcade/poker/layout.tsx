import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { StaffTrialNote } from "@/components/casino/staff-trial-note";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { openOrStaffTrial } from "@/lib/staff-trial";

export default async function PokerLayout({
	children,
}: {
	children: ReactNode;
}) {
	const trial = await openOrStaffTrial("poker");
	return (
		<ChanceGames>
			<PageContainer className="space-y-4">
				<PageHeader
					description="Texas hold'em against other players. Up to six share a table."
					title="Poker"
				/>
				<CasinoSubNav
					links={[
						{ href: "/arcade/poker", label: "Play" },
						{ href: "/arcade/poker/practice", label: "Practice" },
						{ href: "/arcade/poker/history", label: "History" },
						{ href: "/arcade/poker/fair", label: "Provably fair" },
					]}
				/>
				{trial ? <StaffTrialNote /> : null}
				{children}
			</PageContainer>
		</ChanceGames>
	);
}
