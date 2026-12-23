// The privacy switches (#755) for the posts the activity bridge makes about a
// player (./activity-bridge.ts): a wedding and Titan+. The other kinds it
// mirrors are news of the casino or the event itself.
import type { FeedKind } from "@hype/contracts/feed-settings";
import { ProfileModel } from "@hype/db";

import { sharesMoment } from "./moment-posts";

const PRIVATE_KINDS = ["marriage", "plus_donation"] as const;

interface Draft {
	authorSteamId?: string | undefined;
	kind: string;
	payload: Record<string, unknown>;
}

const switchOf = (kind: string): FeedKind | undefined =>
	PRIVATE_KINDS.find((known) => known === kind);

/** Everyone a post is about: its author and the two of a wedding. */
const peopleOf = ({ authorSteamId, payload }: Draft): string[] =>
	[authorSteamId, payload.proposerSteamId, payload.accepterSteamId].filter(
		(steamId): steamId is string =>
			typeof steamId === "string" && steamId !== ""
	);

/** The posts that everyone they are about lets into the feed. */
export async function sharedPosts<T extends Draft>(
	drafts: readonly T[]
): Promise<T[]> {
	const people = drafts.flatMap((draft) =>
		switchOf(draft.kind) ? peopleOf(draft) : []
	);
	if (people.length === 0) {
		return [...drafts];
	}
	const profiles = await ProfileModel.find({ steamId: { $in: people } })
		.select("steamId settings")
		.lean<
			{
				settings?: Parameters<typeof sharesMoment>[0]["settings"];
				steamId: string;
			}[]
		>();
	const playerOf = new Map(
		profiles.map((profile) => [profile.steamId, profile])
	);
	return drafts.filter((draft) => {
		const kind = switchOf(draft.kind);
		return (
			!kind ||
			peopleOf(draft).every((steamId) => {
				const player = playerOf.get(steamId);
				return !player || sharesMoment(player, kind);
			})
		);
	});
}
