import { ContractsTabs } from "@/components/contracts-hub/contracts-header";
import { DailyCoinCard } from "@/components/daily-games/daily-coin-card";
import { Dailies } from "@/components/progression/dailies";
import { QuoteOfTheDay } from "@/components/progression/quote-of-the-day";
import { SAMPLE_DAILIES } from "@/components/progression/samples";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SampleSkeleton } from "@/components/site/skullet";

/** One line on a phone, like most quotes of the day. */
const QUOTE = { speaker: "Soldier", text: "A quote as long as most of them." };

/**
 * Daily tasks while they load: the real tabs, header and task lists drawn from
 * layout samples, every word hidden behind Skullet's bars.
 */
export default function DailiesLoading() {
	return (
		<PageContainer>
			<SampleSkeleton id="dailies" label="Loading your daily tasks">
				<ContractsTabs view="dailies" />
				<PageHeader
					description="Complete tasks every day to earn gems."
					title="Daily tasks"
				/>
				<QuoteOfTheDay quote={QUOTE} />
				<div className="mb-4">
					<DailyCoinCard status={{ coins: 1, kind: "play" }} />
				</div>
				<Dailies initial={SAMPLE_DAILIES} />
			</SampleSkeleton>
		</PageContainer>
	);
}
