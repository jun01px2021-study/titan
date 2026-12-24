"use client";

import { SampleSkeleton } from "@/components/site/skullet";

import { InboxList } from "./inbox";
import { SAMPLE_INBOX } from "./message-samples";

/** The inbox while its page loads. */
export function InboxSkeleton() {
	return (
		<SampleSkeleton id="inbox" label="Loading your messages">
			<InboxList rows={SAMPLE_INBOX} />
		</SampleSkeleton>
	);
}
