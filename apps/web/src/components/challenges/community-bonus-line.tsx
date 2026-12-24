"use client";

import {
	type CommunityWeekBonus,
	communityBonusHours,
	communityBonusPromise,
	communityBonusText,
} from "@hype/contracts/community-bonus";
import { ZapIcon } from "lucide-react";

import { useNow } from "@/components/community/use-now";
import { timeLeft } from "@/components/seasons/season-look";

/** What it says: what is to come, what runs now, or that it is over. */
function bonusWords(
	bonus: CommunityWeekBonus,
	done: boolean,
	now: number
): { text: string; title: string } {
	const left = bonus.endsAt ? timeLeft(bonus.endsAt, now) : null;
	if (left) {
		return {
			text: `Every server has ${communityBonusText(bonus)} right now. It ends in ${left}.`,
			title: "Bonus unlocked",
		};
	}
	return done
		? {
				text: `Every server had ${communityBonusText(bonus)} for up to ${communityBonusHours(bonus)}.`,
				title: "Bonus over",
			}
		: { text: communityBonusPromise(bonus), title: "Bonus at 100%" };
}

/** The boost a community week unlocks for every server (#335). */
export function CommunityBonusLine({
	bonus,
	done,
}: {
	bonus: CommunityWeekBonus;
	done: boolean;
}) {
	const { text, title } = bonusWords(bonus, done, useNow());
	return (
		<div className="mt-4 flex items-start gap-3 rounded-lg bg-tint p-3 text-sm">
			<ZapIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
			<p className="min-w-0" suppressHydrationWarning>
				<b className="block">{title}</b>
				<span className="text-muted-foreground">{text}</span>
			</p>
		</div>
	);
}
