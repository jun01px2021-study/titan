import { cn } from "@hype/ui/lib/utils";
import { BotIcon, EyeIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ClassIcon } from "@/components/core/class-icon";
import { PlayerLink } from "@/components/social/profile-hover";
import { isTfClass } from "@/lib/class-avatar";
import { PlayerFace } from "./player-faces";
import type { LivePlayer } from "./types";
import { titleCase } from "./utils";

/** What a player is doing on the server: watching or a class; null while they pick one. */
function doing(player: LivePlayer): { icon: ReactNode; says: string } | null {
	if (player.team === "spectator") {
		return { icon: <EyeIcon className="size-2.5" />, says: "spectating" };
	}
	return isTfClass(player.className)
		? {
				icon: <ClassIcon className="size-3.5" tfClass={player.className} />,
				says: titleCase(player.className),
			}
		: null;
}

/**
 * The people on a server, on one line, in every server list: their pictures in
 * their team's ring, each with a small mark of their class, then a mark per bot
 * (`bots`, for a list that shows them). Past `max` the rest fold into "+N".
 */
export function PlayerIcons({
	bots = 0,
	className,
	max,
	players,
}: {
	bots?: number;
	className?: string;
	max: number;
	players: readonly LivePlayer[];
}) {
	const total = players.length + bots;
	if (total === 0) {
		return null;
	}
	const shown = players.slice(0, max);
	const botsShown = Math.min(bots, max - shown.length);
	const more = total - shown.length - botsShown;
	return (
		<div className={cn("flex items-center gap-2.5 pr-1.5 pb-1", className)}>
			{shown.map((p) => {
				const mark = doing(p);
				return (
					<PlayerLink
						aria-label={mark ? `${p.name}, ${mark.says}` : p.name}
						className="relative inline-flex shrink-0 rounded-full"
						key={p.steamId}
						steamId={p.steamId}
					>
						<PlayerFace player={p} size="sm" />
						{mark ? (
							<span className="absolute -right-1.5 -bottom-1.5 grid size-4 place-items-center rounded-full bg-card text-muted-foreground">
								{mark.icon}
							</span>
						) : null}
					</PlayerLink>
				);
			})}
			{botsShown > 0 ? (
				<span
					aria-label={`${bots} ${bots === 1 ? "bot" : "bots"}`}
					className="flex items-center"
					role="img"
				>
					{Array.from({ length: botsShown }, (_, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: identical marks, never reordered
						<span className="bot-face" key={i} title="Bot">
							<BotIcon aria-hidden="true" className="m-auto size-3.5" />
						</span>
					))}
				</span>
			) : null}
			{more > 0 ? (
				<span className="text-muted-foreground text-xs tabular-nums">
					+{more}
				</span>
			) : null}
		</div>
	);
}
