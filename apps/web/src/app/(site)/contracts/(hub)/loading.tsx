import { ContractsHubPage } from "@/components/contracts-hub/contracts-hub-page";
import { DEFAULT_VIEW } from "@/components/contracts-hub/hub-url";
import { sampleHub } from "@/components/contracts-hub/sample-hub";
import { SampleSkeleton } from "@/components/site/skullet";

/** A fixed moment, so the sample board is the same on the server and in the browser. */
const SAMPLE_NOW = Date.UTC(2026, 0, 1, 12);

/**
 * The first few cards only: Skullet measures every word of the skeleton in
 * the browser before the page can paint, and the full sample board of 16
 * cards cost phones over two seconds for cards below the fold.
 */
const SAMPLE = sampleHub(SAMPLE_NOW, "busy");
const LOADING_HUB = { ...SAMPLE, contracts: SAMPLE.contracts.slice(0, 4) };

/**
 * A Contracts tab while it loads: the real tabs, header, summary, filters
 * and cards drawn from the hub's layout sample, every word hidden behind
 * Skullet's bars. Drawn as Daily, the tab a bare /contracts opens.
 */
export default function ContractsLoading() {
	return (
		<SampleSkeleton id="contracts" label="Loading your contracts">
			<ContractsHubPage
				initial={LOADING_HUB}
				initialView={DEFAULT_VIEW}
				tab="daily"
			/>
		</SampleSkeleton>
	);
}
