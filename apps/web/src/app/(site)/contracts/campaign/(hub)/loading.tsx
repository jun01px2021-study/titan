import { ChallengesHub } from "@/components/challenges/challenges-hub";
import { CommunityCard } from "@/components/challenges/community-card";
import {
	SAMPLE_CHALLENGES_HUB,
	SAMPLE_COMMUNITY,
} from "@/components/challenges/samples";
import { ContractsHeader } from "@/components/contracts-hub/contracts-header";
import { PageContainer } from "@/components/site/page-header";
import { SampleSkeleton } from "@/components/site/skullet";

/**
 * The Campaign tab while it loads: the real tabs, header, community goal and
 * campaign cards drawn from layout samples, every word hidden behind
 * Skullet's bars.
 */
export default function CampaignLoading() {
	return (
		<PageContainer>
			<SampleSkeleton id="campaign" label="Loading the campaigns">
				<div className="space-y-6">
					<ContractsHeader tab="campaign" />
					<CommunityCard data={SAMPLE_COMMUNITY} />
					<ChallengesHub initial={SAMPLE_CHALLENGES_HUB} />
				</div>
			</SampleSkeleton>
		</PageContainer>
	);
}
