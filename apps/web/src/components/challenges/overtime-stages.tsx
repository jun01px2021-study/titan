import {
	type CommunityOvertime,
	overtimeStageText,
} from "@hype/contracts/community-overtime";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useId } from "react";

import { Num } from "@/components/core/num";
import { CommunityRewardTiles, type RewardArt } from "./community-reward-tiles";
import "@/community.css";

/**
 * What each stage of Overtime gives (#1970), in pictures and words, with the
 * reached ones marked.
 */
export function OvertimeStages({
	art,
	overtime,
}: {
	art: RewardArt;
	overtime: CommunityOvertime;
}) {
	const titleId = useId();
	return (
		<section aria-labelledby={titleId} className="cg-card">
			<h3 className="font-bold text-base" id={titleId}>
				Overtime stages
			</h3>
			<p className="mt-1 text-muted-foreground text-sm">
				The goal is met, and the week goes on. Every point from now on fills the
				next stage. One point of your own in Overtime is enough to get them all:
				a stage pays when it is reached, and the ones reached before your first
				point pay when the week ends.
			</p>
			<ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
				{overtime.stages.map((stage) => {
					const reached = overtime.points >= stage.points;
					return (
						<li
							className={cn(
								"min-w-0 space-y-2 rounded-xl p-3 text-sm",
								reached ? "bg-brand/20" : "bg-tint"
							)}
							key={stage.stage}
						>
							<div className="flex flex-wrap items-center justify-between gap-x-3">
								<p className="text-muted-foreground tabular-nums">
									Stage {stage.stage}: <Num value={stage.points} />
								</p>
								{reached ? (
									<p className="inline-flex items-center gap-1 font-semibold text-emerald-700 text-xs dark:text-emerald-400">
										<CheckIcon aria-hidden="true" className="size-3" />
										Reached
									</p>
								) : null}
							</div>
							<CommunityRewardTiles
								art={art}
								reward={{ chests: stage.chests, gems: 0 }}
							/>
							<p className="font-semibold">{overtimeStageText(stage)}</p>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
