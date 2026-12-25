import { REBIRTH_TITLES } from "@hype/contracts/career-titles";
import {
	nextRebirthMilestone,
	REBIRTH_CHEST_LUCK_PCT,
	REBIRTH_CREDIT_PCT,
	REBIRTH_MILESTONES,
	REBIRTH_PERK_FROM,
	rebirthMilestoneText,
	rebirthPerks,
} from "@hype/contracts/rebirth-perks";
import { cn } from "@hype/ui/lib/utils";

import { RebirthMark } from "@/components/rebirth/rebirth-mark";
import { CareerTitleName, YoursMark } from "./career-title";
import { Panel } from "./rebirth-parts";

const HINT = `From R${REBIRTH_PERK_FROM}, every rebirth adds ${REBIRTH_CREDIT_PCT.step}% more credits and ${REBIRTH_CHEST_LUCK_PCT.step}% chest luck, up to ${REBIRTH_CREDIT_PCT.max}% each. Rebirths you already did count. The titles are yours to wear.`;

/** What the next rebirth adds to the two growing perks. */
function nextStep(count: number): string {
	const now = rebirthPerks(count);
	const after = rebirthPerks(count + 1);
	if (count + 1 < REBIRTH_PERK_FROM) {
		return `These start at R${REBIRTH_PERK_FROM}.`;
	}
	if (after.creditPct === now.creditPct) {
		return "Both are at their cap.";
	}
	return `R${count + 1} makes them +${after.creditPct}% and ${after.chestLuckPct}%.`;
}

/** The two growing perks: what the player has, and what the next adds. */
function YourPerks({ count }: { count: number }) {
	const perks = rebirthPerks(count);
	const credits = `+${perks.creditPct}% credits from level-ups and campaign contracts`;
	const luck = `${perks.chestLuckPct}% chance a level-up chest comes one rarity higher`;
	return (
		<div className="space-y-1 rounded-xl bg-tint-strong p-3 text-sm">
			<p className="font-semibold">{credits}</p>
			<p className="font-semibold">{luck}</p>
			<p className="text-muted-foreground text-xs">{nextStep(count)}</p>
		</div>
	);
}

/**
 * Rebirth perks (#756): the bonus every rebirth adds from R5, then every
 * milestone with the title it brings, the player's own ticked. `count` is left out for a visitor.
 */
export function RebirthPerksPanel({ count }: { count?: number }) {
	const reached = count === undefined ? [] : rebirthPerks(count).milestones;
	const next = count === undefined ? null : nextRebirthMilestone(count);
	return (
		<Panel hint={HINT} title="Perks and titles">
			{count === undefined ? null : <YourPerks count={count} />}
			<ul className="space-y-1">
				{REBIRTH_MILESTONES.map((m) => {
					const isNext = next?.at === m.at;
					const title = REBIRTH_TITLES.find((t) => t.from === m.at);
					return (
						<li
							aria-current={isNext ? "step" : undefined}
							className={cn(
								"flex items-center gap-3 rounded-lg px-3 py-2 text-sm",
								isNext && "bg-tint-strong"
							)}
							key={m.at}
						>
							<RebirthMark count={m.at} size="md" />
							<span className="min-w-0 flex-1">
								{rebirthMilestoneText(m)}
								{title ? (
									<span className="block text-muted-foreground text-xs">
										Title: <CareerTitleName title={title} />
									</span>
								) : null}
							</span>
							{reached.includes(m.at) ? <YoursMark /> : null}
							{isNext ? (
								<span className="shrink-0 text-muted-foreground text-xs">
									Next
								</span>
							) : null}
						</li>
					);
				})}
			</ul>
		</Panel>
	);
}
