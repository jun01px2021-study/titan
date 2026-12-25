import {
	PRESTIGE_FROM_LEVEL,
	PRESTIGE_STEP_LEVELS,
	PRESTIGE_TITLES,
} from "@hype/contracts/career-titles";
import { cn } from "@hype/ui/lib/utils";

import { LevelNum } from "@/components/core/num";
import { LevelBadge } from "@/components/progression/level-badge";
import { CareerTitleName, YoursMark } from "./career-title";
import { Panel } from "./rebirth-parts";

const HINT = `Prestige goes by your lifetime level, so a rebirth never sets it back. From level ${PRESTIGE_FROM_LEVEL.toLocaleString("en-US")}, every ${PRESTIGE_STEP_LEVELS} levels bring a medal, and each new metal a title.`;

/**
 * Prestige rewards (#756): the lifetime level of each metal and its title,
 * the player's own ticked. `lifetimeLevel` is left out for a visitor.
 */
export function PrestigePanel({ lifetimeLevel }: { lifetimeLevel?: number }) {
	const next =
		lifetimeLevel === undefined
			? undefined
			: PRESTIGE_TITLES.find((title) => title.from > lifetimeLevel);
	return (
		<Panel hint={HINT} title="Prestige">
			<ul className="space-y-1">
				{PRESTIGE_TITLES.map((title) => {
					const isNext = next?.key === title.key;
					return (
						<li
							aria-current={isNext ? "step" : undefined}
							className={cn(
								"flex items-center gap-3 rounded-lg px-3 py-2 text-sm",
								isNext && "bg-tint-strong"
							)}
							key={title.key}
						>
							<LevelBadge
								kind="career"
								level={title.from}
								showNumber={false}
								size={36}
							/>
							<span className="min-w-0 flex-1">
								{title.metal}, from level <LevelNum value={title.from} />
								<span className="block text-muted-foreground text-xs">
									Title: <CareerTitleName title={title} />
								</span>
							</span>
							{lifetimeLevel !== undefined && lifetimeLevel >= title.from ? (
								<YoursMark />
							) : null}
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
