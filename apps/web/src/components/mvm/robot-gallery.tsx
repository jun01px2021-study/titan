"use client";

// The robots of a mission to look at one by one (#1961), for the staff review:
// the same preview the Mission Maker has, with nothing to change. A file of
// its own, as it brings the item list and the 3D stage with it.

import { cn } from "@hype/ui/lib/utils";
import { useMemo, useState } from "react";

import type { Mission } from "@/lib/mvm/mission";
import { robotList } from "@/lib/mvm/robot-list";
import { faceOf } from "@/lib/mvm/robots";

import { RobotIcon } from "./robot-face";
import { BotCard } from "./robot-preview";

export function RobotGallery({
	mission,
}: {
	mission: Pick<Mission, "missions" | "templates" | "waves">;
}) {
	const { templates } = mission;
	const robots = useMemo(() => robotList(mission), [mission]);
	const [at, setAt] = useState(0);
	const open = robots[at] ?? robots[0];
	if (!open) {
		return (
			<p className="text-muted-foreground text-sm">
				This mission has no robots to look at.
			</p>
		);
	}
	return (
		<div className="@container grid min-w-0 gap-3" data-robot-gallery="">
			<div className="flex flex-wrap gap-1">
				{robots.map((bot, place) => {
					const face = faceOf(bot, templates);
					return (
						<button
							aria-label={face.label}
							aria-pressed={bot === open}
							className={cn(
								"rounded-xl p-1 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring",
								bot === open ? "bg-brand/40" : "hover:bg-tint-strong"
							)}
							key={bot.id}
							onClick={() => setAt(place)}
							title={face.label}
							type="button"
						>
							<RobotIcon face={face} size="lg" />
						</button>
					);
				})}
			</div>
			<BotCard bot={open} key={open.id} templates={templates} />
		</div>
	);
}
