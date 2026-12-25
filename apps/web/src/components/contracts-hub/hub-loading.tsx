import { SampleSkeleton } from "@/components/site/skullet";

import { ContractsHubPage } from "./contracts-hub-page";
import { displayState, isOpen } from "./hub-model";
import { type ContractsTab, isBoardTab, scopeHub } from "./hub-tabs";
import { DEFAULT_VIEW } from "./hub-url";
import { sampleHub } from "./sample-hub";

/** A fixed moment, so the sample board is the same on the server and in the browser. */
const SAMPLE_NOW = Date.UTC(2026, 0, 1, 12);

/** The board of a player with nothing taken, as most visits are. */
const BOARD = sampleHub(SAMPLE_NOW, "none");
/** Daily and Campaign of a player with a few running. */
const LISTS = sampleHub(SAMPLE_NOW, "busy");

/**
 * A Contracts tab while it loads: the real tabs, header, banner and cards
 * drawn from the hub's layout sample, every word hidden behind Skullet's
 * bars. The first few cards only: Skullet measures every word of the skeleton
 * in the browser before the page can paint, and the full sample board of 16
 * cards cost phones over two seconds for cards below the fold.
 */
export function HubLoading({ tab }: { tab: ContractsTab }) {
	const sample = isBoardTab(tab) ? BOARD : LISTS;
	const open = scopeHub(sample, tab).contracts.filter((c) =>
		isOpen(displayState(c, SAMPLE_NOW))
	);
	return (
		<SampleSkeleton
			id={`contracts-${tab}`}
			label="Loading your contracts"
			wholePage
		>
			<ContractsHubPage
				initial={{ ...sample, contracts: open.slice(0, 4) }}
				initialView={DEFAULT_VIEW}
				still
				tab={tab}
			/>
		</SampleSkeleton>
	);
}
