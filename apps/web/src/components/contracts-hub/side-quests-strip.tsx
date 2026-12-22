import {
	type RunningSideQuest,
	type RunningSideQuests,
	SIDE_QUEST_NAMES,
} from "@hype/contracts/sidequests";
import { cn } from "@hype/ui/lib/utils";

import { steamConnectUrl } from "@/lib/steam-connect";

/** "for RED", or "RED vs BLU race" for a race (#941). */
function teamLabel(team: RunningSideQuest["team"]): string {
	return team === "both" ? "RED vs BLU race" : `for ${team.toUpperCase()}`;
}

const TEAM_CLASS = {
	blue: "text-sky-500",
	both: "text-amber-500",
	red: "text-red-500",
} as const;

/** "4 min left", "under a minute left" from the API's clock. */
function timeLeft(endsAt: string, now: string): string {
	const seconds = (Date.parse(endsAt) - Date.parse(now)) / 1000;
	if (!(seconds >= 60)) {
		return "under a minute left";
	}
	return `${Math.floor(seconds / 60)} min left`;
}

/**
 * Side objectives running on the game servers right now (titantf/titan#865):
 * a team contract one server started by itself. Every player of the team who
 * helps gets the reward, so the strip names the server and joins it.
 * Nothing shows while no server runs one.
 */
export function SideQuestsStrip({
	data,
	className,
}: {
	data: RunningSideQuests | null;
	className?: string;
}) {
	if (!data || data.quests.length === 0) {
		return null;
	}
	return (
		<section
			aria-label="Side objectives running now"
			className={cn("rounded-lg border bg-card p-3 text-sm", className)}
			data-side-quests=""
		>
			<h2 className="mb-2 font-semibold">Side objectives running now</h2>
			<ul className="grid gap-2">
				{data.quests.map((q) => (
					<li
						className="flex flex-wrap items-center gap-x-3 gap-y-1"
						key={`${q.connect}-${q.startedAt}`}
					>
						<span className={cn("font-medium", TEAM_CLASS[q.team])}>
							{SIDE_QUEST_NAMES[q.kind]} {teamLabel(q.team)}
						</span>
						{q.goal ? (
							<span className="text-muted-foreground">{q.goal}</span>
						) : null}
						<span className="text-muted-foreground">
							{q.server}, {timeLeft(q.endsAt, data.now)}
						</span>
						<a
							className="font-medium underline underline-offset-2"
							href={steamConnectUrl(q.connect)}
						>
							Join
						</a>
					</li>
				))}
			</ul>
		</section>
	);
}
