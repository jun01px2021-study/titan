// The title items the site makes itself for its roles (#945) and the community
// titles the list starts with (#192). `ensureRoleTitleDefinitions`
// (./role-sync.ts) makes the ones that do not exist yet.
import { COMMUNITY_TITLES } from "@hype/contracts/community-titles";
import {
	CONTRIBUTOR_NAME,
	CONTRIBUTOR_TAG_COLOR,
} from "@hype/contracts/linked-accounts";
import { ROLE_MARKS } from "@hype/contracts/role-marks";
import { communityTitleKey } from "@hype/contracts/title-keys";
import { TITLE_TONE_HEX } from "@hype/contracts/titles-catalog";

import { ADMIN_RANK_TITLE_DEFINITIONS } from "./admin-rank-titles";
import { CAREER_TITLE_DEFINITIONS } from "./career-titles";
import { CONTRIBUTOR_LEVEL_TITLE_DEFINITIONS } from "./contributor-level-titles";
import { DONOR_LEVEL_TITLE_DEFINITIONS } from "./donor-level-titles";
import type { TitleDefinitionInput } from "./grants";
import { TITLE_LEVEL_DEFINITIONS } from "./role-levels";

/**
 * The title items of the site's fixed keys, named and coloured as the site
 * already shows them: the role marks next to a name (contracts/role-marks.ts)
 * and the Contributor chat tag worn in game (contracts/linked-accounts.ts).
 * Sponsor has no look yet: a title tone. The career titles (#756) have
 * colours of their own. The admin ranks, donor levels, Hero,
 * YouTube and Twitch take their badge's colour. No Event host item (#836).
 * The community titles (#192) are only made here: the owners give and take
 * them (./community-titles.ts), never this sync.
 */
export const ROLE_TITLE_DEFINITIONS: readonly TitleDefinitionInput[] = [
	{
		color: ROLE_MARKS.admin.color,
		key: "role.admin",
		text: ROLE_MARKS.admin.label,
	},
	{ color: ROLE_MARKS.mod.color, key: "role.mod", text: ROLE_MARKS.mod.label },
	{ color: ROLE_MARKS.plus.color, key: "plus", text: ROLE_MARKS.plus.label },
	{ color: CONTRIBUTOR_TAG_COLOR, key: "contributor", text: CONTRIBUTOR_NAME },
	{ color: TITLE_TONE_HEX.red, key: "sponsor", text: "Sponsor" },
	...ADMIN_RANK_TITLE_DEFINITIONS,
	...CAREER_TITLE_DEFINITIONS,
	...CONTRIBUTOR_LEVEL_TITLE_DEFINITIONS,
	...DONOR_LEVEL_TITLE_DEFINITIONS,
	...TITLE_LEVEL_DEFINITIONS,
	...COMMUNITY_TITLES.map(({ color, name }) => ({
		color,
		key: communityTitleKey(name),
		text: name,
	})),
];
