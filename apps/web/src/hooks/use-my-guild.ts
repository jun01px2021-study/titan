"use client";

import type { MyGuilds } from "@hype/contracts/guilds";
import { guildCan } from "@hype/contracts/guilds-limits";
import { useQuery } from "@tanstack/react-query";

import { useFeatureSwitches } from "@/hooks/use-feature-switches";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { MY_GUILD_KEY } from "@/lib/live/query-keys";

/**
 * The viewer's guild, open invites and open requests (`GET /api/guilds/me`).
 * Asks only for a signed-in player while guilds are on; `enabled` holds it
 * back until something needs the answer (a menu that opens).
 */
export function useMyGuild(enabled = true) {
	const { data: me } = useMe();
	const { guilds } = useFeatureSwitches();
	return useQuery({
		enabled: Boolean(enabled && me && guilds),
		queryFn: () => api.get<MyGuilds>("/api/guilds/me"),
		queryKey: MY_GUILD_KEY,
		staleTime: 60_000,
	});
}

/** The viewer's guild tag when their rank may invite players, else null. */
export function useInviteTag(enabled = true): string | null {
	const { data } = useMyGuild(enabled);
	const mine = data?.membership;
	return mine && guildCan(mine.rank, "invite") ? mine.guild.tag : null;
}
