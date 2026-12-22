"use client";

import { CommandGroup, CommandItem } from "@hype/ui/components/command";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";

import type { MentionCandidate } from "@/components/core/mention-picker/use-mention-search";
import { PlayerName } from "@/components/flair/player-name";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { api } from "@/lib/api-client";

/** Rows in the empty palette: a glance, not a list. */
const RECENT_LIMIT = 5;

/**
 * The empty ⌘K palette, signed in (#1056): the players the viewer played,
 * talked or traded with lately and the ones online now, from the same
 * ranking as every player picker. Each row: picture, name in their Titan+
 * colours, an online dot and why they are here ("Played together 2h ago").
 */
export function CommandRecentPlayers({
	onPick,
}: {
	onPick: (href: Route) => void;
}) {
	const { data } = useQuery({
		queryFn: ({ signal }) =>
			api.get<{ items: MentionCandidate[] }>(
				"/api/core/search/users",
				{ limit: RECENT_LIMIT, q: "" },
				{ signal }
			),
		queryKey: ["palette", "recent-players"],
		staleTime: 60_000,
	});
	const players = data?.items ?? [];
	if (players.length === 0) {
		return null;
	}
	return (
		<CommandGroup heading="Recent players">
			{players.map((p) => (
				<CommandItem
					key={p.steamId}
					keywords={[p.name, p.username ?? ""]}
					onSelect={() => onPick(`/u/${p.steamId}` as Route)}
					value={`recent ${p.steamId}`}
				>
					<PlayerPicture className="size-6" player={p} />
					<span className="flex min-w-0 flex-1 flex-col">
						<span className="flex min-w-0 items-center gap-1.5">
							<PlayerName
								className="min-w-0 truncate"
								flair={p.flair}
								nameColor={p.nameColor}
								steamId={p.steamId}
								tags={p.tags}
							>
								{p.name}
							</PlayerName>
							<PlayerLevel steamId={p.steamId} />
							{p.online ? (
								<span
									aria-label="Online now"
									className="size-2 shrink-0 rounded-full bg-emerald-500"
									role="img"
									title="Online now"
								/>
							) : null}
						</span>
						{p.reason ? (
							<span className="truncate text-muted-foreground text-xs">
								{p.reason}
							</span>
						) : null}
					</span>
				</CommandItem>
			))}
		</CommandGroup>
	);
}
