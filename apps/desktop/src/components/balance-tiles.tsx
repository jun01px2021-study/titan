import { cn } from "cn";
import type { CSSProperties } from "react";

import {
	formatCredits,
	formatCreditsFull,
	formatNumber,
	formatNumberFull,
} from "../lib/format";
import { currencyArt } from "../lib/web-assets";

// The website's wallet tiles (apps/web/src/components/site/balances.tsx,
// BalanceTiles) for the launcher's account menu: the coin art and name on
// top, the amount below, short from 10,000 up. The exact figure is in the
// tile's title and the screen-reader text.

const ITEMS = [
	{
		format: formatCredits,
		full: formatCreditsFull,
		key: "credits",
		label: "Credits",
	},
	{
		format: formatNumber,
		full: formatNumberFull,
		key: "gems",
		label: "Gems",
	},
	{
		format: formatNumber,
		full: formatNumberFull,
		key: "luckycoins",
		label: "Lucky coins",
	},
	{
		format: formatNumber,
		full: formatNumberFull,
		key: "tickets",
		label: "Reward tickets",
	},
] as const;

export function BalanceTiles({
	balances,
	className,
}: {
	balances: Record<string, number>;
	className?: string;
}) {
	return (
		<div className={cn("grid grid-cols-2 gap-1", className)}>
			{ITEMS.map((item) => {
				const amount = balances[item.key] ?? 0;
				const full = `${item.label}: ${item.full(amount)}`;
				const art = currencyArt(item.key);
				return (
					// As on the website (#1111): a narrow tile puts the art above the
					// name, so "Lucky coins" shows whole, and sizes the amount to fit.
					<div
						className="@container flex min-w-0 flex-col gap-1 rounded-lg bg-background/70 px-2 py-1.5 dark:bg-background/45"
						key={item.key}
						title={full}
					>
						<span
							aria-hidden="true"
							className="flex min-w-0 @[5.5rem]:flex-row flex-col items-start @[5.5rem]:items-center @[5.5rem]:gap-1.5 gap-1 text-[11px] text-muted-foreground leading-4"
						>
							{art ? (
								// biome-ignore lint/performance/noImgElement: a Vite app, no next/image; the bundled coin art
								<img
									alt=""
									className="size-4 shrink-0"
									height={16}
									src={art}
									width={16}
								/>
							) : null}
							<span className="max-w-full truncate">{item.label}</span>
						</span>
						<span className="sr-only">{full}</span>
						<span
							aria-hidden="true"
							className="whitespace-nowrap font-semibold text-[length:min(0.875rem,calc(100cqi/(var(--chars)*0.58)))] tabular-nums leading-5"
							style={{ "--chars": item.format(amount).length } as CSSProperties}
						>
							{item.format(amount)}
						</span>
					</div>
				);
			})}
		</div>
	);
}
