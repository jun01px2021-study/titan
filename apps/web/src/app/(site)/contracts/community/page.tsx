// The Community tab (#1504): what everyone on the servers works on together.
// The legend hunt while one is open (#1667), then the week's community
// contract, with what each place earns and the weeks before.
import {
	frontLegend,
	type LegendsHunt,
	nextLegend,
} from "@hype/contracts/legends-hunt";
import type { Metadata } from "next";

import { CommunityCard } from "@/components/challenges/community-card";
import type { CommunityOverview } from "@/components/challenges/types";
import { ContractsHeader } from "@/components/contracts-hub/contracts-header";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import { LegendsContractCard } from "@/components/contracts-hub/legends-contract-card";
import { LegendsBanner } from "@/components/legends/legends-banner";
import { HandlerFact } from "@/components/merchants/handler-fact";
import { communityFact } from "@/components/merchants/handler-facts";
import { PageContainer } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
import { getLegendsHunt } from "@/lib/legends-hunt";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.community,
	path: TAB_HREF.community,
	title: "Community contract",
});

/**
 * The legend hunt while one is open: its community contract card while a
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

export default async function CommunityContractPage() {
	const [data, hunt] = await Promise.all([
		apiGet<CommunityOverview>("/api/challenges/community"),
		getLegendsHunt(),
	]);
	return (
		<PageContainer>
			<ContractsHeader tab="community" />
			<div className="space-y-6">
				<HuntBanner hunt={hunt} />
				<CommunityCard data={data} />
				<HandlerFact fact={communityFact(data)} topic="community" />
			</div>
		</PageContainer>
	);
}
