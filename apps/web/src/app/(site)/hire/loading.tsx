import { HireView } from "@/components/hire/hire-view";
import {
	SAMPLE_HIRE_BOARD,
	SAMPLE_HIRE_MINE,
} from "@/components/hire/sample-hire";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SampleSkeleton } from "@/components/site/skullet";

/** The hire page while it loads: its real layout from a sample, barred. */
export default function HireLoading() {
	return (
		<PageContainer className="max-w-7xl">
			<SampleSkeleton id="hire" label="Loading player hire">
				<PageHeader
					description="Hire a player as a target on the Idle server, paid by the minute."
					title="Player hire"
				/>
				<HireView
					board={SAMPLE_HIRE_BOARD}
					kind={null}
					mine={SAMPLE_HIRE_MINE}
					signedIn
					steamId="76561190000000000"
				/>
			</SampleSkeleton>
		</PageContainer>
	);
}
