import { achievementStates } from "@/components/achievements/catalog";
import { adminBadgeOf } from "@/components/admin-xp/rank-badge";
import { contributorLevelOf } from "@/components/social/contributor-level-chip";
import { donorLevelOf } from "@/components/social/donor-level-chip";
import { FeaturedBadgesEdit } from "@/components/social/featured-badges-edit";
import { roleLevelsOf } from "@/components/social/role-level-chip";
import type { ProfileView } from "@/components/social/types";

/**
 * "Pin to profile" on the medals page (#769): the same picker and the same
 * saved choice as the badge row of your profile's header (#1430), with the
 * medals first. The row keeps the order you give it.
 */
export function MedalPins({ profile }: { profile: ProfileView }) {
	return (
		<FeaturedBadgesEdit
			bare
			coins={achievementStates(profile)
				.filter((s) => s.tier >= 0)
				.map((s) => ({ id: s.achievement.id, tier: s.tier }))}
			label="Pin to profile"
			levels={{
				adminBadge: adminBadgeOf(profile),
				contributorLevel: contributorLevelOf(profile),
				donorLevel: donorLevelOf(profile),
				roleLevels: roleLevelsOf(profile),
			}}
			medalsFirst
			saved={profile.featuredBadges ?? []}
			steamId={profile.user.steamId}
		/>
	);
}
