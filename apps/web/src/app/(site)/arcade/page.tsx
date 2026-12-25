import type { ArcadeOverview } from "@hype/contracts/arcade-overview";
import { buttonVariants } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { cn } from "@hype/ui/lib/utils";
import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { ArcadeConfirmCard } from "@/components/age/arcade-confirm-card";
import { arcadeLandingView } from "@/components/age/arcade-gate-view";
import { ArcadeSignInCard } from "@/components/age/arcade-sign-in-card";
import { FarmTeaser } from "@/components/arcade/farm/farm-teaser";
import {
	AllGameCards,
	OpenGameCards,
	SleighCard,
} from "@/components/arcade/hub/game-cards";
import { ArcadeOverviewProvider } from "@/components/arcade/hub/overview-provider";
import type { CasinoLeaderboardRow } from "@/components/casino/types";
import { UserChip } from "@/components/casino/user-chip";
import { Num } from "@/components/core/num";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SectionVisit } from "@/components/site/section-visit";
import { apiGet, apiGetPublic } from "@/lib/api";
import { getFeatureFlags } from "@/lib/feature-flags";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description:
		"Titan's arcade for TF2 players: the weekly Lottery, Break the Safe, Coinflips, Super Jackpot, giveaways, Titan Farm, The Climb and the top arcade players.",
	path: "/arcade",
	title: "Arcade",
});

const BREADCRUMBS = breadcrumbList([{ name: "Arcade", path: "/arcade" }]);

/** How every game stands now. The page also opens when it cannot be read. */
const readOverview = async (): Promise<ArcadeOverview | null> => {
	try {
		return await apiGet<ArcadeOverview>("/api/casino/overview");
	} catch (error) {
		unstable_rethrow(error);
		return null;
	}
};

export default async function ArcadePage() {
	const view = arcadeLandingView(await getMe());
	if (view === "open-games") {
		const [overview, flags] = await Promise.all([
			readOverview(),
			getFeatureFlags(),
		]);
		return (
			<PageContainer className="space-y-6">
				<JsonLd data={BREADCRUMBS} />
				<PageHeader
					description="Grow a crop on Titan Farm and climb today's tower on The Climb."
					title="Arcade"
				/>
				<FarmTeaser />
				<SectionVisit section="arcade">
					<ArcadeOverviewProvider initial={overview}>
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
							{overview?.sleigh ? <SleighCard /> : null}
							<OpenGameCards flags={flags} />
						</div>
					</ArcadeOverviewProvider>
				</SectionVisit>
			</PageContainer>
		);
	}
	const [overview, leaderboard, flags] = await Promise.all([
		readOverview(),
		apiGetPublic<{ items: CasinoLeaderboardRow[] }>(
			"/api/casino/leaderboard",
			{},
			{ revalidate: 60 }
		),
		getFeatureFlags(),
	]);
	return (
		<PageContainer className="space-y-6">
			<JsonLd data={BREADCRUMBS} />
			<PageHeader
				description="Grow a crop on Titan Farm, spend lucky coins earned on the servers and host giveaways. Every game that picks a winner is provably fair."
				title="Arcade"
			/>
			{view === "sign-in" ? <ArcadeSignInCard /> : null}
			{view === "question" ? <ArcadeConfirmCard /> : null}
			<FarmTeaser />
			<SectionVisit section="arcade">
				<ArcadeOverviewProvider initial={overview}>
					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						{overview?.sleigh ? <SleighCard /> : null}
						<AllGameCards flags={flags} />
					</div>
				</ArcadeOverviewProvider>
			</SectionVisit>

			<Card>
				<CardHeader>
					<CardTitle>Arcade leaderboards</CardTitle>
					<CardDescription>
						Top players by score and their arcade record.
					</CardDescription>
				</CardHeader>
				<CardContent className="px-0">
					{leaderboard.items.length === 0 ? (
						<p className="px-6 py-8 text-center text-muted-foreground text-sm">
							No players yet.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="w-10 pl-6">#</TableHead>
									<TableHead>Name</TableHead>
									<TableHead className="text-right">Coinflip wins</TableHead>
									<TableHead className="text-right">Coinflip losses</TableHead>
									<TableHead className="text-right">Jackpot wins</TableHead>
									<TableHead className="text-right">Safes opened</TableHead>
									<TableHead className="pr-6 text-right">
										Lotteries won
									</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{leaderboard.items.map((row) => (
									<TableRow key={row.user.id}>
										<TableCell className="pl-6 font-mono text-muted-foreground text-xs">
											{row.rank}
										</TableCell>
										<TableCell>
											<UserChip user={row.user} />
										</TableCell>
										<TableCell
											className={cn(
												"text-right font-mono tabular-nums",
												row.coinflipWins > 0 && "text-success"
											)}
										>
											<Num value={row.coinflipWins} />
										</TableCell>
										<TableCell
											className={cn(
												"text-right font-mono tabular-nums",
												row.coinflipLosses > 0 && "text-destructive"
											)}
										>
											<Num value={row.coinflipLosses} />
										</TableCell>
										<TableCell
											className={cn(
												"text-right font-mono tabular-nums",
												row.jackpotWins > 0 && "text-success"
											)}
										>
											<Num value={row.jackpotWins} />
										</TableCell>
										<TableCell className="text-right font-mono tabular-nums">
											<Num value={row.safesOpened} />
										</TableCell>
										<TableCell className="pr-6 text-right font-mono tabular-nums">
											<Num value={row.lotteriesWon} />
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
			<div className="flex justify-end">
				<Link
					className={buttonVariants({ size: "sm", variant: "ghost" })}
					href="/leaderboards"
				>
					All leaderboards
				</Link>
			</div>
		</PageContainer>
	);
}
