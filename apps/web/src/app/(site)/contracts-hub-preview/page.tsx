import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ContractsHubPreview } from "@/components/contracts-hub/contracts-hub-preview";
import { CONTRACTS_TABS } from "@/components/contracts-hub/hub-tabs";
import type { SampleState } from "@/components/contracts-hub/sample-hub";

export const metadata: Metadata = {
	robots: { follow: false, index: false },
	title: "Contracts hub preview",
};

const STATES: SampleState[] = ["busy", "empty", "signed-out", "loading"];

/**
 * Dev only: the contracts hub on sample data (no API call), for screenshots
 * and design review. `?state=empty` is a player who holds nothing yet,
 * `?state=signed-out` a visitor, `?state=loading` the skeleton; `?tab=campaign` or `?tab=bounties` draws that
 * tab of the Contracts page (Daily by default). Production
 * answers 404.
 */
export default async function ContractsHubPreviewPage({
	searchParams,
}: {
	searchParams: Promise<{ state?: string; tab?: string }>;
}) {
	if (process.env.NODE_ENV === "production") {
		notFound();
	}
	const { state, tab } = await searchParams;
	const picked = STATES.find((s) => s === state) ?? "busy";
	const pickedTab = CONTRACTS_TABS.find((t) => t === tab) ?? "daily";
	// One clock for the server render and the browser, so both draw the same.
	const now = Math.floor(Date.now() / 1000) * 1000;
	return (
		<ContractsHubPreview
			key={`${picked}-${pickedTab}`}
			now={now}
			state={picked}
			tab={pickedTab}
		/>
	);
}
