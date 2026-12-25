import type { ReferralRules } from "@hype/contracts/referrals";

import { Coin3D } from "@/components/core/coin/coin-3d";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { Num } from "@/components/core/num";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { barText, ReferralSteps } from "./referral-steps";

/** /referrals for a visitor who is not signed in: the reward and how it works (#2090). */
export function ReferralsVisitor({ rules }: { rules: ReferralRules }) {
	return (
		<PageContainer className="space-y-5">
			<PageHeader
				description={
					<>
						Bring a friend to Titan. When they reach {barText(rules)}, you both
						get <CurrencyAmount amount={rules.rewardGems} currency="gems" />.
					</>
				}
				title="Referrals"
			/>
			<section
				aria-labelledby="referral-start-heading"
				className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-brand/15 p-4 sm:p-5"
			>
				<div className="min-w-0 space-y-2">
					<h2
						className="font-display font-extrabold text-xl uppercase"
						id="referral-start-heading"
					>
						Get your invite link
					</h2>
					<p className="flex items-center gap-1.5 font-display font-extrabold text-2xl uppercase tabular-nums">
						<Coin3D currency="gems" size={30} />
						<Num value={rules.rewardGems} /> each
					</p>
					<p className="text-sm">
						Sign in to see your link and who joined with it. In game, type{" "}
						<code>!invite</code>: no website needed.
					</p>
				</div>
				<SteamSignInButton callbackURL="/referrals" size="lg" />
			</section>
			<ReferralSteps rules={rules} />
			<p className="text-muted-foreground text-sm">
				Up to {rules.maxPaidPer30Days} paid referrals in any 30 days and{" "}
				{rules.maxPaidTotal} in total. Referring your own second account gets
				both accounts banned.
			</p>
		</PageContainer>
	);
}
