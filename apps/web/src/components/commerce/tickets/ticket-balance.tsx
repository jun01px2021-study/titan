import type { RewardTicketSummary } from "@hype/contracts/reward-tickets";
import { Progress } from "@hype/ui/components/progress";

import { Coin3D } from "@/components/core/coin/coin-3d";
import { Num } from "@/components/core/num";
import { countLabel } from "@/lib/format";

import { ticketProgress } from "./ticket-math";

/** The way to the next redemption; not shown with lifetime Titan+. */
function NextRedemption({ summary }: { summary: RewardTicketSummary }) {
	const { redeemCost: cost, redeemDays } = summary.settings;
	const { missing, percent, redemptions } = ticketProgress(
		summary.balance,
		cost
	);
	const next = countLabel(redeemDays, "day");
	const ready = redemptions > 0;
	return (
		<div className="space-y-2">
			<Progress
				aria-label="Tickets for the next redemption"
				className="[&_[data-slot=progress-track]]:h-2"
				value={percent}
			/>
			<p className="flex flex-wrap justify-between gap-x-3 text-sm">
				<span className="font-medium">
					{ready
						? `Enough for ${countLabel(redemptions * redeemDays, "day")} of Titan+`
						: `${summary.balance} of ${countLabel(cost, "ticket")}`}
				</span>
				<span className="text-muted-foreground">
					{ready
						? `${missing} more for the next ${next}`
						: `${missing} more for ${next} of Titan+`}
				</span>
			</p>
		</div>
	);
}

/** The top of the page: the ticket in 3D, how many you have and how far they go. */
export function TicketBalance({ summary }: { summary: RewardTicketSummary }) {
	return (
		<section
			aria-label="Your tickets"
			className="flex flex-col gap-5 rounded-xl bg-card p-5 sm:flex-row sm:items-center sm:gap-7 sm:p-6"
		>
			<Coin3D className="mx-auto sm:mx-0" currency="tickets" size={144} />
			<div className="min-w-0 flex-1 space-y-4">
				<p className="flex flex-wrap items-baseline gap-x-2 max-sm:justify-center">
					<span className="font-display font-extrabold text-6xl tabular-nums leading-none">
						<Num value={summary.balance} />
					</span>
					<span className="text-lg text-muted-foreground">
						{summary.balance === 1 ? "ticket" : "tickets"}
					</span>
				</p>
				{summary.plusLifetime ? (
					<p className="text-sm max-sm:text-center">
						You have lifetime Titan+, so there is nothing to redeem.
					</p>
				) : (
					<NextRedemption summary={summary} />
				)}
				<p className="flex flex-wrap gap-x-4 text-muted-foreground text-sm max-sm:justify-center">
					<span>
						Earned <Num value={summary.earned} />
					</span>
					<span>
						Redeemed <Num value={summary.spent} />
					</span>
				</p>
			</div>
		</section>
	);
}
