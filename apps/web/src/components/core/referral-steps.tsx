import type { ReferralRules } from "@hype/contracts/referrals";
import type { ReactNode } from "react";
import { formatPlayTime } from "@/components/commerce/exchange/ledger-format";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { CardArt } from "@/components/site/card-art";
import { formatNumberFull } from "@/lib/format";

const DAY_MS = 86_400_000;

/** "level 5 and 2 h of play on Titan servers" with the server's numbers. */
export const barText = (rules: ReferralRules) =>
	`level ${formatNumberFull(rules.minLevel)} and ${formatPlayTime(rules.minPlaySeconds)} of play on Titan servers`;

/** How it works, in three cards: for players and for visitors. */
export function ReferralSteps({ rules }: { rules: ReferralRules }) {
	const days = Math.round(rules.claimWindowMs / DAY_MS);
	const steps: { art: string; text: ReactNode; title: string }[] = [
		{
			art: "/art/drawn/horn.webp",
			text: (
				<>
					In their first {days} days on our servers they type{" "}
					<code>!invite</code> in game and pick you, or they open your link and
					sign in.
				</>
			),
			title: "Bring a new player",
		},
		{
			art: "/art/tf2/tour-of-duty-ticket.webp",
			text: `Your friend reaches ${barText(rules)} within ${rules.qualifyDays} days. Idle time does not count.`,
			title: "They play",
		},
		{
			art: "/art/currency/gems.webp",
			text: (
				<>
					<CurrencyAmount amount={rules.rewardGems} currency="gems" /> for you
					and <CurrencyAmount amount={rules.rewardGems} currency="gems" /> for
					them, added without a claim.
				</>
			),
			title: "You both get gems",
		},
	];
	return (
		<ol className="grid gap-3 md:grid-cols-3">
			{steps.map((step, i) => (
				<li
					className="group flex items-start gap-3 rounded-xl bg-card p-4"
					key={step.title}
				>
					<CardArt size="sm" src={step.art} />
					<div className="min-w-0">
						<p className="font-display font-extrabold text-brand-text text-sm uppercase">
							Step {i + 1}
						</p>
						<p className="font-medium">{step.title}</p>
						<p className="mt-1 text-muted-foreground text-sm">{step.text}</p>
					</div>
				</li>
			))}
		</ol>
	);
}
