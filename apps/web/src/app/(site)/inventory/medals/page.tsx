import type { FlairMine } from "@hype/contracts/flair";
import {
	type MedalProgress,
	yearsBetween,
} from "@hype/contracts/medal-progress";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";
import type {
	PlayerSeasonsResponse,
	SeasonsResponse,
} from "@hype/contracts/progression";
import type { Metadata } from "next";
import type { MedalSources } from "@/components/inventory/medals/medal-catalog";
import { MedalCollection } from "@/components/inventory/medals/medal-collection";
import { MedalPins } from "@/components/inventory/medals/medal-pins";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGetOrNull, apiGetPublicOrNull } from "@/lib/api";
import { NOINDEX, pageMetadata } from "@/lib/seo";
import { isFullProfile, type ProfileRead } from "@/lib/seo-schema-social";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	...pageMetadata({
		description: "Every badge and medal, earned and still to earn, in 3D.",
		path: "/inventory/medals",
		title: "Medals",
	}),
	...NOINDEX,
};

/** A read that failed for any reason leaves its medals as not earned. */
const soft = <T,>(read: Promise<T | null>): Promise<T | null> =>
	read.catch(() => null);

/**
 * The medal collection (#769, #450): every badge and medal titan gives, from
 * the career, season, collector, rebirth and legacy reads the site has, and
 * the family medals' progress (/api/medals/progress).
 */
export default async function MedalsPage() {
	const me = await getMe();
	if (!me) {
		return (
			<PageContainer>
				<PageHeader
					description="Every badge and medal, earned and still to earn."
					title="Medals"
				/>
				<SignInRequired
					callbackURL="/inventory/medals"
					description="Sign in to see your medals."
				/>
			</PageContainer>
		);
	}
	// An account without a Steam id has no levels or seasons to read.
	const steamId = me.user.steamId ? encodeURIComponent(me.user.steamId) : null;
	const [levels, seasons, overview, flair, progress, profile] =
		await Promise.all([
			steamId
				? soft(
						apiGetOrNull<PlayerLevelsResponse>(
							`/api/social/profiles/${steamId}/levels`
						)
					)
				: null,
			steamId
				? soft(
						apiGetOrNull<PlayerSeasonsResponse>(
							`/api/progression/seasons/players/${steamId}`
						)
					)
				: null,
			soft(apiGetPublicOrNull<SeasonsResponse>("/api/progression/seasons")),
			soft(apiGetOrNull<FlairMine>("/api/flair/mine")),
			soft(apiGetOrNull<MedalProgress>("/api/medals/progress")),
			// What your profile's badge row shows now, for its picker.
			steamId
				? soft(apiGetOrNull<ProfileRead>(`/api/social/profiles/${steamId}`))
				: null,
		]);
	// Worked out here, once, so the page and its hydration agree.
	const since = progress?.memberSince ? new Date(progress.memberSince) : null;
	const sources: MedalSources = {
		flair: flair ? { badgeYear: flair.badgeYear, owned: flair.owned } : null,
		levels,
		progress,
		seasonList: overview?.items ?? [],
		seasons,
		years: since ? yearsBetween(since, new Date()) : null,
	};
	return (
		<MedalCollection
			actions={
				profile && isFullProfile(profile) ? (
					<MedalPins profile={profile} />
				) : null
			}
			sources={sources}
		/>
	);
}
