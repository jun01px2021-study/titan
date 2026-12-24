// `GET /challenges/community`: what the in-game page of the community goal shows
// on top of the bootstrap section `community` (#198): the reward and the top
// helpers. Names come from the list the website shows, with the same accounts
// left out.
import {
	COMMUNITY_GOAL_REWARD,
	COMMUNITY_REWARD_TOP,
} from "@hype/contracts/community-rewards";
import { COMMUNITY_PAGE_TOP, type CommunityPage } from "@hype/game-contract";

import { currentCommunityWeek } from "../../challenges/community";
import { cached } from "../../stats/cache";

/** The top list may be this old; every server reads the same answer. */
const PAGE_TTL_MS = 60_000;
/** The rest of the reward, paid by place when the week ends (#1406). */
const BY_PLACE_LINE = `More for places 1 to ${COMMUNITY_REWARD_TOP}`;

/** The part of a community week the page is made of. */
export interface CommunityPageWeek {
	id: string;
	rewardsByPlace?: boolean;
	topContributors: { points: number; user: { name: string } | null }[];
}

/** The page of `week`. A place keeps its number when the account above it is gone. */
export function communityPageOf(week: CommunityPageWeek | null): CommunityPage {
	if (!week) {
		return { week: null };
	}
	return {
		week: {
			id: week.id,
			rewards: week.rewardsByPlace
				? [COMMUNITY_GOAL_REWARD, BY_PLACE_LINE]
				: [COMMUNITY_GOAL_REWARD],
			top: week.topContributors
				.slice(0, COMMUNITY_PAGE_TOP)
				.flatMap(({ points, user }, i) =>
					user && points >= 1
						? [{ name: user.name, points: Math.floor(points), rank: i + 1 }]
						: []
				),
		},
	};
}

export const communityPage = (): Promise<CommunityPage> =>
	cached("game:community-page", PAGE_TTL_MS, async () =>
		communityPageOf(await currentCommunityWeek())
	);
