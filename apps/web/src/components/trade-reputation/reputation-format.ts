// The words and colours of trade ratings (#1695).
import type { TradeReputation } from "@hype/contracts/trade-reputation";
import type { TradeRatingValue } from "@hype/contracts/trade-reputation-limits";

import { countLabel } from "@/lib/format";

export const RATING_LABEL: Record<TradeRatingValue, string> = {
	negative: "Negative",
	neutral: "Neutral",
	positive: "Positive",
};

export const RATING_TONE: Record<TradeRatingValue, string> = {
	negative: "text-destructive",
	neutral: "text-muted-foreground",
	positive: "text-success",
};

/** "+12", "0", "−3". */
export const scoreText = (score: number): string => {
	if (score === 0) {
		return "0";
	}
	return score > 0 ? `+${score}` : `−${-score}`;
};

export const scoreTone = (score: number): string => {
	if (score === 0) {
		return RATING_TONE.neutral;
	}
	return score > 0 ? RATING_TONE.positive : RATING_TONE.negative;
};

/** The chip in words, for its tooltip and for screen readers. */
export const scoreWords = ({
	score,
	trades,
}: Pick<TradeReputation, "score" | "trades">): string =>
	`Trade score ${scoreText(score)}, ${countLabel(trades, "finished trade")}`;
