"use client";

import type { WeeklyDrops } from "@hype/contracts/item-history";
import { Progress } from "@hype/ui/components/progress";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

import { ResetClock } from "@/components/core/reset-clock";
import { useIsSample } from "@/components/site/skullet";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

import { ITEMS_KEY } from "../query-keys";
import { WEEKLY_DROPS_PATH } from "./drop-text";

/**
 * "3 of 7 weekly drops" (#157) for the signed-in player: the item drops of this
 * week that are sure when they play. Nothing for visitors, while staff have it
 * turned off, or while the count is still coming. A page that read the count on
 * the server passes it as `initial`, so the line does not push the page down.
 */
export function WeeklyDropsLine({
	className,
	initial,
}: {
	className?: string;
	initial?: WeeklyDrops;
}) {
	const sample = useIsSample();
	const { data: me } = useMe();
	const signedIn = Boolean(me?.user.steamId) && !sample;
	const { data } = useQuery({
		enabled: signedIn,
		initialData: initial,
		queryFn: () => api.get<WeeklyDrops>(WEEKLY_DROPS_PATH),
		queryKey: [...ITEMS_KEY, "drops-weekly"],
		retry: false,
		staleTime: 60_000,
	});
	if (!(signedIn && data && data.goal > 0)) {
		return null;
	}
	const { goal } = data;
	// More can drop by chance: the line stays at "7 of 7".
	const had = Math.min(data.count, goal);
	return (
		<Progress
			aria-label="Weekly drops"
			className={cn("items-baseline gap-x-3 gap-y-2", className)}
			max={goal}
			value={had}
		>
			<span className="text-sm tabular-nums">
				<strong className="font-semibold">{had}</strong> of {goal} weekly drops
			</span>
			<span className="text-muted-foreground text-xs sm:ml-auto">
				New week: <ResetClock weekday={1} />
			</span>
		</Progress>
	);
}
