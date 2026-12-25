/**
 * The day's challenge: its twist, what its goals pay and how a run goes. The
 * buttons under it are the caller's: the two ways to play, or the sign-in.
 */
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play-rules";
import {
	DEFENCE,
	DEFENCE_GOALS,
	type DefenceGoal,
	defenceTwist,
} from "@hype/contracts/farm-defence-rules";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CurrencyText } from "@/components/core/currency-amount";
import { ResetClock } from "@/components/core/reset-clock";
import { countLabel, formatCredits } from "@/lib/format";

const goalPay = ({ creditsCents, seeds }: DefenceGoal): string =>
	[
		formatCredits(creditsCents, { unit: true }),
		seeds > 0 ? countLabel(seeds, "seed") : null,
	]
		.filter(Boolean)
		.join(" and ");

export function DefenceChallenge({
	children,
	day,
	waves,
}: {
	children: ReactNode;
	day: number;
	/** The most waves the player held in one run today. */
	waves: number;
}) {
	const twist = defenceTwist(day);
	const { actions, dailyXp } = ARCADE_PLAY_RULES.farm;
	return (
		<div className="fd-challenge">
			<div className="space-y-1.5">
				<h2 className="fd-title">Daily challenge {day}</h2>
				<p>
					<strong>{twist.name}.</strong> {twist.text}
				</p>
				<p className="fd-soft">
					The same waves for everyone. A new challenge every day at{" "}
					<ResetClock />.
				</p>
			</div>
			<ul className="fd-goals">
				{DEFENCE_GOALS.map((goal) => {
					const done = waves >= goal.waves;
					return (
						<li data-done={done ? "" : undefined} key={goal.waves}>
							<span className="fd-goal-waves">
								{done ? <CheckIcon aria-hidden /> : null}
								Hold {goal.waves} waves
								{done ? <span className="sr-only"> (done)</span> : null}
							</span>
							<span>
								<CurrencyText>{goalPay(goal)}</CurrencyText>
							</span>
						</li>
					);
				})}
			</ul>
			<div className="fd-actions">{children}</div>
			<p className="fd-soft">
				Robots walk from the right to your barn, and after {DEFENCE.barn} hits
				it falls. Plant crops in their way with the scrap they leave behind, and
				plant the same crop on a tile again to raise its level. Every wave you
				hold pays {actions.wave} XP, up to {dailyXp} XP a day with the rest of
				the farm. A free run has new waves each time and no goals.
			</p>
		</div>
	);
}
