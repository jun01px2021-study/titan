"use client";

import type { HuntClaimResult, HuntView } from "@hype/contracts/hunt";
import { Button } from "@hype/ui/components/button";
import { Progress } from "@hype/ui/components/progress";
import { AwardIcon, TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { ConfettiBurst } from "@/components/core/micro/confetti-burst";
import { QualityTag } from "@/components/items/item-image";
import { ItemPicture } from "@/components/items/item-picture";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { PlayerLink } from "@/components/social/profile-hover";
import { formatViewerDateTime } from "@/lib/utc";

import { heldLine } from "./hunt-words";

type Prize = Pick<HuntView, "gems" | "prize" | "title">;

/** The Iconic item, the gems and the title. */
export function HuntPrize({
	children,
	prize: { gems, prize, title },
}: {
	children?: ReactNode;
	prize: Prize;
}) {
	return (
		<section
			aria-labelledby="hunt-prize"
			className="overflow-hidden rounded-2xl bg-card"
		>
			{prize ? (
				<div className="hunt-prize-art">
					<ItemPicture
						alt=""
						className="size-40 object-contain"
						item={prize}
						size={160}
					/>
				</div>
			) : null}
			<div className="space-y-4 p-5">
				<div className="space-y-1">
					<h2 className="text-muted-foreground text-sm" id="hunt-prize">
						The prize
					</h2>
					{prize ? (
						<>
							<p className="text-balance font-display font-extrabold text-2xl leading-tight">
								{prize.name}
							</p>
							<QualityTag quality={prize.quality} />
						</>
					) : null}
				</div>
				<ul className="space-y-2 font-semibold text-sm">
					<li>
						<CurrencyAmount
							amount={gems}
							className="gap-2"
							currency="gems"
							iconClassName="size-5 scale-100"
						/>
					</li>
					<li className="flex items-center gap-2">
						<AwardIcon
							aria-hidden="true"
							className="size-5 text-muted-foreground"
						/>
						The title {title}
					</li>
				</ul>
				{children}
			</div>
		</section>
	);
}

/** The way to win, in place of the clues, for the player who has all nine. */
export function HuntClaim({
	busy,
	onClaim,
}: {
	busy: boolean;
	onClaim: () => void;
}) {
	return (
		<section
			aria-labelledby="hunt-claim"
			className="hunt-panel space-y-5 p-5 sm:p-6"
			data-tone="red"
		>
			<h2
				className="text-balance font-display font-extrabold text-2xl uppercase leading-none sm:text-3xl"
				id="hunt-claim"
			>
				You have all nine cards
			</h2>
			<p className="text-pretty text-white/90">
				Claim the win and the hunt is yours. You keep the cards.
			</p>
			<Button
				busy={busy}
				className="h-12 w-full bg-white text-[#611619] text-base hover:bg-white/90"
				onClick={onClaim}
				size="lg"
			>
				<TrophyIcon aria-hidden="true" /> Claim the win
			</Button>
		</section>
	);
}

/** How many cards this player has. */
export function HuntHand({
	failed,
	held,
	loading,
	onRetry,
	signedIn,
	total,
}: {
	/** The cards of this player did not load. */
	failed: boolean;
	held: number;
	loading: boolean;
	onRetry: () => void;
	signedIn: boolean;
	total: number;
}) {
	if (!signedIn) {
		return (
			<div className="space-y-3">
				<p className="text-pretty text-muted-foreground text-sm">
					Sign in to see which cards you have.
				</p>
				<SteamSignInButton className="h-11 w-full" size="lg" />
			</div>
		);
	}
	if (loading) {
		return (
			<p className="text-muted-foreground text-sm" role="status">
				Looking for your cards…
			</p>
		);
	}
	if (failed) {
		return (
			<div className="space-y-3">
				<p className="text-muted-foreground text-sm">
					Couldn't look up your cards.
				</p>
				<Button className="h-10 px-4" onClick={onRetry} variant="secondary">
					Try again
				</Button>
			</div>
		);
	}
	const line = heldLine(held, total);
	return (
		<div className="space-y-3">
			<p className="font-semibold text-sm">{line}</p>
			<Progress aria-label={line} max={total} value={held} />
			{held === total ? null : (
				<p className="text-pretty text-muted-foreground text-xs">
					A card counts while it is in your inventory: found, traded or bought.
					Not while it is wrapped or for sale.
				</p>
			)}
		</div>
	);
}

/** The won hunt: who, and when. `claimed` is this player's own win just now. */
export function HuntWon({
	claimed,
	hunt,
	mine,
}: {
	claimed: HuntClaimResult | undefined;
	hunt: HuntView;
	mine: boolean;
}) {
	const { endedAt, winner } = hunt;
	return (
		<section
			aria-labelledby="hunt-won"
			className="hunt-panel space-y-3 p-6 sm:p-8"
			data-tone="red"
		>
			{claimed && !claimed.repeated ? (
				<ConfettiBurst count={40} spread={220} />
			) : null}
			<TrophyIcon aria-hidden="true" className="size-10 text-[#ffd98a]" />
			<h2
				className="text-balance break-words font-display font-extrabold text-4xl uppercase leading-none sm:text-5xl"
				id="hunt-won"
			>
				{mine ? "You won the hunt" : `${winner?.name || "A player"} won`}
			</h2>
			<p className="text-pretty text-white/90">
				{mine
					? "You were the first with all nine cards. The prize is in your inventory, and the cards stay yours."
					: "The first player with all nine cards. Everyone keeps the cards they have."}
			</p>
			<p className="flex flex-wrap items-center gap-x-3 text-sm text-white/85">
				{winner && !mine ? (
					<PlayerLink
						className="py-2 font-semibold text-white underline underline-offset-4"
						steamId={winner.steamId}
					>
						See the winner's profile
					</PlayerLink>
				) : null}
				{endedAt ? (
					<time dateTime={endedAt} suppressHydrationWarning>
						{formatViewerDateTime(endedAt)}
					</time>
				) : null}
			</p>
		</section>
	);
}
