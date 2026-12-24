"use client";

import {
	type MissionTimeMission,
	openingGroup,
} from "@hype/contracts/mission-times";
import { CheckIcon } from "lucide-react";

import { Stars } from "./mission-team";
import { mostStars } from "./mission-times";
import { useMyStars } from "./use-my-stars";

/** The chest of each star count, with the ones the viewer has or still misses. */
export function MissionStarRewards({
	chests,
	mission,
}: {
	chests: readonly { chest: string; stars: number }[];
	mission: MissionTimeMission;
}) {
	const mine = useMyStars();
	const most = mine
		? (mostStars(mine.get(mission.id), openingGroup(mission))?.stars ?? 0)
		: null;
	return (
		<ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
			{chests.map(({ chest, stars }) => (
				<li
					className="flex min-w-0 flex-col gap-1 rounded-lg bg-card px-3 py-2.5 text-sm"
					key={stars}
				>
					<span className="text-muted-foreground">
						First <Stars stars={stars} />
					</span>
					<b>{chest} Chest</b>
					{most === null ? null : (
						<span className="flex items-center gap-1 text-muted-foreground text-xs">
							{stars <= most ? (
								<>
									<CheckIcon aria-hidden className="size-3.5 text-success" />
									You have it
								</>
							) : (
								"Still to get"
							)}
						</span>
					)}
				</li>
			))}
		</ul>
	);
}
