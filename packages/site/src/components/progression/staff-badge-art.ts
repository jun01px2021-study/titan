import { ADMIN_RANKS } from "@hype/contracts/admin-xp";
import {
	ADMIN_RANK_BADGES,
	CONTRIBUTOR_LEVEL_BADGES,
} from "@hype/contracts/level-badges";

import type { BadgeKey } from "@/components/badges-3d/badge-keys";

/*
 * The art of the admin and contributor level badges (#1240), by badge key
 * (badge-keys.ts): Designer 2's SVGs in apps/web/public/level-badges, one per
 * admin rank (`admin:<rank>`) and per contributor level
 * (`contributor-level:<1-5>`), listed in @hype/contracts/level-badges. A
 * single admin level can take its own art under `admin:<rank>:<step>`; a
 * level's own key wins over its rank's.
 */
export const STAFF_BADGE_ART: Readonly<Record<BadgeKey, string>> = {
	...Object.fromEntries(
		ADMIN_RANKS.map((rank) => [`admin:${rank}`, ADMIN_RANK_BADGES[rank].src])
	),
	...Object.fromEntries(
		CONTRIBUTOR_LEVEL_BADGES.map((art, i) => [
			`contributor-level:${i + 1}`,
			art.src,
		])
	),
};

/** The art for a key, then for its rank (the key less its last part). */
export function staffBadgeArt(
	key: BadgeKey,
	art: Readonly<Record<BadgeKey, string>> = STAFF_BADGE_ART
): string | null {
	if (Object.hasOwn(art, key)) {
		return art[key] ?? null;
	}
	const parts = key.split(":");
	if (parts.length < 3) {
		return null;
	}
	const rankKey = parts.slice(0, -1).join(":");
	return Object.hasOwn(art, rankKey) ? (art[rankKey] ?? null) : null;
}
