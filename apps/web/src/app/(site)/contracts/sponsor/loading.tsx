import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SampleSkeleton } from "@/components/site/skullet";

/** The page while it loads, its words hidden behind Skullet's bars. */
export default function SponsorQuestLoading() {
	return (
		<PageContainer>
			<SampleSkeleton id="sponsor-quest" label="Loading your sponsored quests">
				<PageHeader
					description="Pay for a daily contract in credits."
					title="Sponsor a quest"
				/>
				<div className="h-64 rounded-xl bg-card" />
			</SampleSkeleton>
		</PageContainer>
	);
}
