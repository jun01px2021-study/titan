import { buttonVariants } from "@hype/ui/components/button";
import {
	Card,
	CardAction,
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
import type { Metadata, Route } from "next";
import Link from "next/link";

import { ArcadeConfirmCard } from "@/components/age/arcade-confirm-card";
import { arcadeLandingView } from "@/components/age/arcade-gate-view";
import { ArcadeSignInCard } from "@/components/age/arcade-sign-in-card";
import { FarmTeaser } from "@/components/arcade/farm/farm-teaser";
import { Countdown } from "@/components/casino/countdown";
import { ordinal } from "@/components/casino/format";
import type {
	CasinoLeaderboardRow,
	CasinoOverview,
} from "@/components/casino/types";
import { UserChip } from "@/components/casino/user-chip";
import { CurrencyText } from "@/components/core/currency-amount";
import { Credits, Num } from "@/components/core/num";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { CardArt } from "@/components/site/card-art";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SectionCount, TodoMark } from "@/components/site/section-count";
import { NewHere, SectionVisit } from "@/components/site/section-visit";
import { apiGet, apiGetPublic } from "@/lib/api";
import { getFeatureFlags } from "@/lib/feature-flags";
import { formatNumber } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description:
		"Titan's arcade for TF2 players: the weekly Lottery, Break the Safe, Coinflips, Super Jackpot, giveaways, Titan Farm, The Climb and the top arcade players.",
	path: "/arcade",
	title: "Arcade",
});

/** What a game's card can wait for (#1869), by the page it opens. */
const CARD_TODO = [
	"farm-check-in",
	"farm-harvest",
	"farm-water",
	"fortune-check-in",
] as const;

function GameCard({
	href,
	art,
	title,
	description,
	stat,
	footer,
}: {
	href: Route;
	/** A file in public/art (see CardArt). */
	art: string;
	title: string;
	description: string;
	stat?: React.ReactNode;
	footer?: React.ReactNode;
}) {
	return (
		<Link className="group" href={href}>
			<Card className="h-full transition-colors group-hover:bg-tint-strong">
				<CardHeader className="gap-x-3">
					<CardTitle className="font-display font-extrabold text-lg uppercase leading-tight">
						{title}
						<NewHere className="ml-2 align-middle" id={href} />
						<TodoMark
							className="ml-2 align-middle"
							id={href}
							kinds={CARD_TODO}
						/>
						{href === "/arcade/lottery" ? (
							<SectionCount
								className="ml-2 align-middle"
								sections={["lottery"]}
							/>
						) : null}
					</CardTitle>
					<CardDescription>
						<CurrencyText>{description}</CurrencyText>
					</CardDescription>
					<CardAction>
						<CardArt src={art} />
					</CardAction>
				</CardHeader>
				{stat || footer ? (
					<CardContent className="space-y-1">
						{stat ? (
							<p className="flex items-center gap-2 font-mono font-semibold text-2xl tabular-nums">
								{stat}
							</p>
						) : null}
						{footer ? (
							<p className="text-muted-foreground text-xs">{footer}</p>
						) : null}
					</CardContent>
				) : null}
			</Card>
		</Link>
	);
}

const BREADCRUMBS = breadcrumbList([{ name: "Arcade", path: "/arcade" }]);

/** The games without a stake or a draw: open to every player (#1753). */
function OpenGameCards({ fishing, mine }: { fishing: boolean; mine: boolean }) {
	return (
		<>
			<GameCard
				art="/arcade/farm/tf2/fruit/pumpkin.webp"
				description="Grow crops with drips and harvest them for credits and XP. No stakes."
				href="/arcade/farm"
				title="Titan Farm"
			/>
			<GameCard
				art="/art/site/climb.svg"
				description="Climb today's tower. A new one every day at 00:00 UTC, the same for everyone."
				href="/arcade/climb"
				title="The Climb"
			/>
			{mine ? (
				<GameCard
					art="/arcade/mine/tf2/mine-cart.webp"
					description="Hit the rock for ore, buy helpers and smelt gold bars for credits and XP. No stakes."
					href="/arcade/mine"
					title="Australium Mine"
				/>
			) : null}
			{fishing ? (
				<GameCard
					art="/arcade/fishing/tf2/catch-mackerel.webp"
					description="Cast your line, strike when the float dips and reel in 24 things for credits and XP. No stakes."
					href="/arcade/fishing"
					title="The Old Pond"
				/>
			) : null}
		</>
	);
}

export default async function ArcadePage() {
	const view = arcadeLandingView(await getMe());
	if (view === "open-games") {
		const { fishing, mine } = await getFeatureFlags();
		return (
			<PageContainer className="space-y-6">
				<JsonLd data={BREADCRUMBS} />
				<PageHeader
					description="Grow a crop on Titan Farm and climb today's tower on The Climb."
					title="Arcade"
				/>
				<FarmTeaser />
				<SectionVisit section="arcade">
					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						<OpenGameCards fishing={fishing} mine={mine} />
					</div>
				</SectionVisit>
			</PageContainer>
		);
	}
	const [overview, leaderboard, flags] = await Promise.all([
		apiGet<CasinoOverview>("/api/casino/overview"),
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
				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					<GameCard
						art="/art/tf2/skins/resupply-locker.webp"
						description="One free coin a day for three short games. Every play pays gems and XP. Nothing is staked."
						href="/arcade/daily"
						title="Daily Games"
					/>
					<GameCard
						art="/art/site/lottery.svg"
						description="Weekly draw. One lucky coin per ticket."
						footer={
							<>
								Lottery #{overview.lottery.number} ·{" "}
								<Num value={overview.lottery.ticketCount} /> tickets · draws in{" "}
								<Countdown to={overview.lottery.drawAt} />
							</>
						}
						href="/arcade/lottery"
						stat={<Credits cents={overview.lottery.pot} />}
						title="Lottery"
					/>
					{flags.bingo ? (
						<GameCard
							art="/art/site/bingo.svg"
							description="A shared draw every half hour. Your first card is free."
							href="/arcade/bingo"
							title="Bingo"
						/>
					) : null}
					<GameCard
						art="/art/site/safe.svg"
						description="Guess the 4-digit PIN for 5 lucky coins."
						footer={`The ${ordinal(overview.safe.number)} safe · ${formatNumber(overview.safe.attemptCount)} attempts`}
						href="/arcade/breakthesafe"
						stat={<Credits cents={overview.safe.pot} />}
						title="Break the Safe"
					/>
					<GameCard
						art="/art/tf2/gift.webp"
						description="Host or join item giveaways."
						footer={`${formatNumber(overview.giveaways.active)} active giveaways`}
						href="/arcade/giveaways"
						stat={<Credits cents={overview.giveaways.pot} />}
						title="Giveaways"
					/>
					<GameCard
						art="/art/site/coinflip.svg"
						description="A 50/50 flip between two players for lucky coins."
						href="/arcade/coinflips"
						title="Coinflips"
					/>
					<GameCard
						art="/art/site/jackpot.svg"
						description="One pot of lucky coins, one winner."
						href="/arcade/jackpot"
						title="Super Jackpot"
					/>
					{flags.roulette ? (
						<GameCard
							art="/art/site/roulette.svg"
							description="Put lucky coins on the board. One wheel spins for the whole table."
							href="/arcade/roulette"
							title="Roulette"
						/>
					) : null}
					{flags.blackjack ? (
						<GameCard
							art="/art/site/blackjack.svg"
							description="Beat the dealer to 21, with up to seven players at one table."
							href="/arcade/blackjack"
							title="Blackjack"
						/>
					) : null}
					{flags.poker ? (
						<GameCard
							art="/art/site/poker.svg"
							description="Texas hold'em against other players, up to six at one table."
							href="/arcade/poker"
							title="Poker"
						/>
					) : null}
					{flags.crash ? (
						<GameCard
							art="/art/site/crash.svg"
							description="Watch the multiplier climb and cash out before the rocket crashes."
							href="/arcade/crash"
							title="Crash"
						/>
					) : null}
					<OpenGameCards fishing={flags.fishing} mine={flags.mine} />
					<GameCard
						art="/arcade/fortune/crate.webp"
						description="Spin, build your maps, then attack and raid other players."
						href="/arcade/fortune"
						title="Fort Fortune"
					/>
					{flags.rhythm ? (
						<GameCard
							art="/arcade/rhythm/boombox.webp"
							description="Hit the notes on the beat for 40 seconds. Practice is free."
							href="/arcade/rhythm"
							title="Hold the Beat"
						/>
					) : null}
				</div>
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
