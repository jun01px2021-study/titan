"use client";

// All of one waiting creator video on its card (#2002): the video, its facts,
// Approve and Reject, and the conversation. The parts are those of its page.
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQueryClient } from "@tanstack/react-query";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { QueryError } from "@/components/site/query-state";
import { CardConversation } from "@/components/support/card-conversation";

import { SponsorshipDecision } from "./sponsorship-decision";
import { EditSponsorshipButton } from "./sponsorship-editor";
import { SponsorshipFacts, SponsorshipVideo } from "./sponsorship-facts";
import { useRefreshSponsorships, useSponsorship } from "./use-sponsorships";

export function SponsorshipBody({ id }: { id: string }) {
	const client = useQueryClient();
	const refresh = useRefreshSponsorships();
	const { data: s, error, isLoadingError, refetch } = useSponsorship(id);
	const changed = () => {
		refresh();
		client.invalidateQueries({ queryKey: STAFF_QUEUES_KEY });
	};
	if (isLoadingError) {
		return (
			<QueryError
				error={error}
				onRetry={() => refetch()}
				title="Couldn't load this video"
			/>
		);
	}
	if (!s) {
		return <Skeleton className="h-80 rounded-xl" />;
	}
	return (
		// On the card's own fill, the fills of the page's parts take the next one.
		<div className="grid gap-5 lg:grid-cols-2 lg:gap-8 [&_.bg-card]:bg-tint">
			<div className="grid min-w-0 content-start gap-5">
				<SponsorshipVideo link={s.link} />
				{s.ticketNumber === null ? null : (
					<CardConversation
						label="Conversation"
						name="conversation"
						number={s.ticketNumber}
						onChanged={changed}
					/>
				)}
			</div>
			<div className="grid min-w-0 content-start gap-4">
				<SponsorshipDecision onDecided={changed} sponsorship={s} />
				<SponsorshipFacts sponsorship={s} />
				<div>
					<EditSponsorshipButton key={s.id} sponsorship={s} />
				</div>
			</div>
		</div>
	);
}
