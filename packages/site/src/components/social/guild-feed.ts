"use client";

// Guild posts in the home feed (issue #741): the viewer's guild and the post
// fields the guild adds.
import type { PostGuild } from "@hype/contracts/guild-social";
import type { MyGuilds } from "@hype/contracts/guilds";
import type { GuildRank } from "@hype/contracts/guilds-limits";
import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@/hooks/use-hydrated";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import type { FeedPost } from "./types";

/** A feed post with its guild and, in your own guild, your rights there. */
export type GuildFeedPost = FeedPost & {
	canPin?: boolean;
	canRemove?: boolean;
	guild?: PostGuild | null;
};

/** The guild a feed post was written on, if any. */
export const guildOf = (post: FeedPost): PostGuild | null =>
	(post as GuildFeedPost).guild ?? null;

export interface ViewerGuild {
	color: string;
	name: string;
	rank: GuildRank;
	tag: string;
}

/**
 * The signed-in viewer's guild, or null without one. `undefined` while
 * unknown or signed out. Shares its answer with the site's own read (same
 * query key). Also `undefined` until the caller has hydrated: the feed
 * hydrates after the guild widget has the answer, and would draw a tab or a
 * link the server did not (#1424).
 */
export function useViewerGuild(): ViewerGuild | null | undefined {
	const signedIn = Boolean(useMe().data);
	const hydrated = useHydrated();
	const mine = useQuery({
		enabled: signedIn,
		queryFn: () => api.get<MyGuilds>("/api/guilds/me"),
		queryKey: ["guilds", "me"],
		staleTime: 60_000,
	});
	if (!(signedIn && hydrated && mine.data)) {
		return undefined;
	}
	const { membership } = mine.data;
	if (!membership) {
		return null;
	}
	const { color, name, tag } = membership.guild;
	return { color, name, rank: membership.rank, tag };
}
