"use client";

import type { TradeReputation } from "@hype/contracts/trade-reputation";
import { cn } from "@hype/ui/lib/utils";
import { ArrowLeftRightIcon } from "lucide-react";

import { formatNumber } from "@/lib/format";

import { scoreText, scoreTone, scoreWords } from "./reputation-format";
import { useTradeScore } from "./trade-scores";

/**
 * A player's trade score and number of finished trades (#1695), beside their
 * name where people decide to trade with them. A player with neither gets
 * nothing, or "No trades yet" where that helps the choice (`always`).
 */
export function TradeScore({
	always = false,
	className,
	initial,
	steamId,
}: {
	always?: boolean;
	className?: string;
	/** The score, when the page read it on the server. */
	initial?: TradeReputation | null;
	steamId?: string | null;
}) {
	const reputation = useTradeScore(steamId, initial);
	if (!reputation) {
		return null;
	}
	const { score, trades } = reputation;
	const chip = cn(
		"inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-tint-strong px-2 font-medium text-muted-foreground text-xs tabular-nums",
		className
	);
	if (score === 0 && trades === 0) {
		return always ? <span className={chip}>No trades yet</span> : null;
	}
	return (
		<span className={chip} title={scoreWords(reputation)}>
			<span className="sr-only">{scoreWords(reputation)}</span>
			<span
				aria-hidden="true"
				className={cn("font-semibold", scoreTone(score))}
			>
				{scoreText(score)}
			</span>
			<ArrowLeftRightIcon aria-hidden="true" className="size-3" />
			<span aria-hidden="true">{formatNumber(trades)}</span>
		</span>
	);
}
