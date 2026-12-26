import { cn } from "@hype/ui/lib/utils";
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import { useT } from "@/i18n/provider";

import { formatPercent, trendOf } from "./price-history";

const TREND = {
	down: { Icon: ArrowDownRightIcon, tone: "text-destructive", word: "down" },
	flat: { Icon: MinusIcon, tone: "text-muted-foreground", word: "no change" },
	up: { Icon: ArrowUpRightIcon, tone: "text-success", word: "up" },
} as const;

/**
 * A price change: arrow, sign and colour together, so the direction never
 * rests on colour alone. Null (nothing to compare with) reads "None".
 */
export function TrendChip({
	pct,
	className,
}: {
	pct: number | null;
	className?: string;
}) {
	const t = useT();
	if (pct === null) {
		return (
			<span className={cn("text-muted-foreground", className)}>
				{t("None")}
			</span>
		);
	}
	const { Icon, tone, word } = TREND[trendOf(pct)];
	return (
		<span
			className={cn(
				"inline-flex items-center gap-0.5 font-semibold tabular-nums",
				tone,
				className
			)}
		>
			<Icon aria-hidden="true" className="size-[1.1em]" />
			<span className="sr-only">{t(word)} </span>
			{formatPercent(pct)}
		</span>
	);
}
