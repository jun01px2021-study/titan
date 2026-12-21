// The Contributor mark and the guild tag (with its emblem) beside every player
// name (#766): one batched read for a whole list, carried on the shared player
// card (core/user-cards.ts) and the leaderboard rows (routes/stats/shared.ts),
// so no page looks them up per player. Same rules as the profile header
// (social/profile-links.ts): the mark needs commits in a public titantf repo,
// the GitHub link shown and the title worn; guild tags only while guilds are on.
import type { GuildTagRef } from "@hype/contracts/guilds";
import {
	contributorTitleMode,
	LINKED_ACCOUNT_SHOWN_BY_DEFAULT,
} from "@hype/contracts/linked-accounts";
import type { ContributorMark } from "@hype/contracts/player-marks";
import { AccountModel, mongoose, ProfileModel } from "@hype/db";

import { featureOn } from "../../lib/feature-gate";
import { guildTagsByUserId } from "../guilds/tags";

export type { ContributorMark } from "@hype/contracts/player-marks";

export interface PlayerMarks {
	contributor: ContributorMark | null;
	guild: GuildTagRef | null;
}

interface GithubRow {
	contributions?: { commits: number; repo: string }[];
	contributorTitle?: string | null;
	showOnProfile?: boolean | null;
	userId: mongoose.Types.ObjectId;
	username?: string | null;
}

/** Contributor marks by user id string (players without one are absent). */
export async function contributorMarksByUserId(
	userIds: readonly string[]
): Promise<Map<string, ContributorMark>> {
	const out = new Map<string, ContributorMark>();
	const ids = [...new Set(userIds)]
		.filter((id) => mongoose.isObjectIdOrHexString(id))
		.map((id) => new mongoose.Types.ObjectId(id));
	if (ids.length === 0) {
		return out;
	}
	const rows = await AccountModel.find({
		"contributions.0": { $exists: true },
		providerId: "github",
		userId: { $in: ids },
	})
		.select({
			contributions: 1,
			contributorTitle: 1,
			showOnProfile: 1,
			userId: 1,
			username: 1,
		})
		.lean<GithubRow[]>();
	for (const row of rows) {
		const shown =
			Boolean(row.username) &&
			(row.showOnProfile ?? LINKED_ACCOUNT_SHOWN_BY_DEFAULT.github);
		const repos = (row.contributions ?? []).map((r) => ({
			commits: r.commits,
			repo: r.repo,
		}));
		if (
			shown &&
			repos.length > 0 &&
			contributorTitleMode(row.contributorTitle) !== "off"
		) {
			out.set(String(row.userId), { repos });
		}
	}
	return out;
}

/** Both marks by user id string; every id given gets an entry. */
export async function loadPlayerMarks(
	userIds: readonly string[]
): Promise<Map<string, PlayerMarks>> {
	const [contributors, guilds] = await Promise.all([
		contributorMarksByUserId(userIds),
		featureOn("GUILDS_API_ENABLED")
			? guildTagsByUserId(userIds)
			: new Map<string, GuildTagRef>(),
	]);
	return new Map(
		userIds.map((id) => [
			id,
			{
				contributor: contributors.get(id) ?? null,
				guild: guilds.get(id) ?? null,
			},
		])
	);
}

/**
 * Set `player.contributor` on leaderboard rows (one read for the page; the
 * guild tag comes from guilds/tags.ts withGuildTags). Rows keep their order.
 */
export async function withContributorMarks<
	T extends {
		player: { contributor?: ContributorMark | null; steamId: string };
	},
>(rows: T[]): Promise<T[]> {
	const steamIds = [...new Set(rows.map((r) => r.player.steamId))];
	if (steamIds.length === 0) {
		return rows;
	}
	const profiles = await ProfileModel.find({ steamId: { $in: steamIds } })
		.select("steamId userId")
		.lean<{ steamId: string; userId: mongoose.Types.ObjectId }[]>();
	const userOf = new Map(profiles.map((p) => [p.steamId, String(p.userId)]));
	const contributors = await contributorMarksByUserId([...userOf.values()]);
	for (const row of rows) {
		const userId = userOf.get(row.player.steamId);
		row.player.contributor = userId ? (contributors.get(userId) ?? null) : null;
	}
	return rows;
}
