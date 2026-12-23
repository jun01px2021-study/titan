"use client";

import { ToastCard } from "@hype/ui/components/toast-card";
import { CoinsIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { withCurrency } from "@/components/core/currency-amount";
import { CreditsIcon } from "@/components/core/currency-icon";
import { ConfettiBurst } from "@/components/core/micro/confetti-burst";
import { playSfx } from "@/lib/sfx";
import { toast } from "@/lib/toast";

import { freshlyReached } from "./logic";
import { KIND_ICONS } from "./milestone-token";
import type { CommunityMilestone } from "./types";

function line(m: CommunityMilestone): string {
	if (m.kind === "boost") {
		return `${m.reward}. It is live now.`;
	}
	if (m.paidToYou) {
		return `${m.reward}. Paid to you.`;
	}
	return `${m.reward} for everyone who qualifies.`;
}

/**
 * The milestone toast: the shared titan toast with the reward's icon as its
 * badge and a burst behind it, the goal above the title.
 */
export function MilestoneToastCard({
	milestone,
	scope,
}: {
	milestone: CommunityMilestone;
	/** "Weekly goal", "Season goal". */
	scope: string;
}) {
	const Icon = KIND_ICONS[milestone.kind] ?? CoinsIcon;
	return (
		<ToastCard
			badge={
				<>
					<ConfettiBurst count={18} spread={70} />
					{milestone.kind === "credits" ? (
						<CreditsIcon className="relative size-5 scale-100" />
					) : (
						<Icon className="relative" strokeWidth={2.5} />
					)}
				</>
			}
			description={withCurrency(line(milestone))}
			eyebrow={scope}
			title={`${milestone.stretch ? "Stretch milestone" : "Milestone"} reached: ${milestone.percent}%`}
			tone="success"
		/>
	);
}

/** Shows the toast for a reached milestone. */
export function showMilestone(milestone: CommunityMilestone, scope: string) {
	toast.custom(
		() => <MilestoneToastCard milestone={milestone} scope={scope} />,
		{ duration: 6000 }
	);
}

/** At most this many toasts at once; the rest show on the meter. */
const MAX_TOASTS = 2;

/**
 * A pop when a milestone is reached while the page is open: a toast with the
 * stamped token and a bright chime. Only live: the first render (page load)
 * just remembers what is already reached.
 */
export function useMilestoneToast(
	milestones: CommunityMilestone[],
	scope: string
) {
	const seen = useRef<Set<number> | null>(null);
	useEffect(() => {
		const before = seen.current;
		seen.current = new Set(
			milestones.filter((m) => m.reached).map((m) => m.percent)
		);
		if (!before) {
			return;
		}
		const fresh = freshlyReached(before, milestones).reverse();
		if (fresh.length === 0) {
			return;
		}
		playSfx("revealHigh");
		for (const m of fresh.slice(0, MAX_TOASTS)) {
			showMilestone(m, scope);
		}
	}, [milestones, scope]);
}
