// The Campaign tab: the long-running contract sets that count on their own
// (the old challenges hub, `GET /api/challenges/hub`), the community goal
// and the legend hunt while it is on. While the `challenges` flag is off the
// tab shows the hub's campaign contracts instead.
import {
	frontLegend,
	type LegendsHunt,
	nextLegend,
} from "@hype/contracts/legends-hunt";
import type { Metadata } from "next";

import { ChallengesHub } from "@/components/challenges/challenges-hub";
import { CommunityCard } from "@/components/challenges/community-card";
import type { CommunityOverview, Hub } from "@/components/challenges/types";
import { ContractsHeader } from "@/components/contracts-hub/contracts-header";
import { HubTab } from "@/components/contracts-hub/hub-route";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import { LegendsContractCard } from "@/components/contracts-hub/legends-contract-card";
import { LegendsBanner } from "@/components/legends/legends-banner";
import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { getFeatureFlags } from "@/lib/feature-flags";
import { getLegendsHunt } from "@/lib/legends-hunt";
import { type PageSearchParams, searchQueryOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.campaign,
	path: TAB_HREF.campaign,
	title: "Campaign",
});

/**
 * The legend hunt while it is on: its community contract card while a
 * legend is awake or next, else (all beaten or got away) its strip to the
 * update page.
 */
function HuntBanner({ hunt }: { hunt: LegendsHunt | null }) {
	if (!hunt) {
		return null;
	}
	if (frontLegend(hunt.legends) ?? nextLegend(hunt.legends)) {
		return <LegendsContractCard hunt={hunt} />;
	}
	return <LegendsBanner hunt={hunt} nowMs={Date.now()} />;
}

export default async function CampaignPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const [params, flags] = await Promise.all([searchParams, getFeatureFlags()]);
	if (!flags.challenges) {
		return <HubTab params={params} tab="campaign" />;
	}
	const code = typeof params.code === "string" ? params.code : undefined;
	const back = code
		? `${TAB_HREF.campaign}?code=${encodeURIComponent(code)}`
		: TAB_HREF.campaign;
	const me = await getMe();
	const [hub, community, hunt] = await Promise.all([
		me
			? apiGetForPage<Hub>("/api/challenges/hub", undefined, {
					callbackURL: back,
				})
			: null,
		// The community goal is optional: hide it when it can't load.
		apiGetOrNull<CommunityOverview>("/api/challenges/community").catch(
			() => null
		),
		getLegendsHunt(),
	]);

	return (
		<PageContainer className="space-y-6">
			<ContractsHeader tab="campaign" />
			<HuntBanner hunt={hunt} />
			{community ? <CommunityCard data={community} /> : null}
			{hub ? (
				<ChallengesHub
					initial={hub}
					initialCode={code}
					query={searchQueryOf(params)}
				/>
			) : (
				<SignInRequired
					callbackURL={back}
					description="Follow your campaign progress across our servers and redeem event codes."
					title="Sign in to track campaigns"
				/>
			)}
		</PageContainer>
	);
}
