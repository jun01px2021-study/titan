"use client";

import { useStaffQueues } from "@/components/admin/admin-sidebar";
import { FilterChips } from "@/components/admin/kit/controls";
import { WORKSHOP_REVIEW_PAGES } from "@/config/admin-tab-pages";
import { usePageTab } from "@/hooks/use-page-tab";

import { CommunityVoteList } from "./community-vote-list";
import { WorkshopReviewList } from "./review-list";
import { WorkshopReviewSettingsForm } from "./review-settings-form";

/**
 * The two queues of Workshop reviews, each with an address and its own
 * filters there. Submissions counts the votes waiting for the viewer's say,
 * Community votes every one nobody has reviewed.
 */
export function WorkshopReviewTabs({
	canEditSettings,
}: {
	/** Root only: the share and the fewest votes a staff vote needs. */
	canEditSettings: boolean;
}) {
	const [tab, select] = usePageTab(
		WORKSHOP_REVIEW_PAGES,
		"submissions",
		"Admin"
	);
	const { data } = useStaffQueues();
	return (
		<>
			<FilterChips
				className="[&_button]:h-11"
				label="View"
				onChange={(next) => select(next)}
				options={[
					{
						count: data?.workshopReviews,
						label: WORKSHOP_REVIEW_PAGES.submissions.label,
						value: "submissions",
					},
					{
						count: data?.communityVotes,
						label: WORKSHOP_REVIEW_PAGES.votes.label,
						value: "votes",
					},
				]}
				value={tab}
			/>
			{tab === "votes" ? (
				<CommunityVoteList />
			) : (
				<>
					<WorkshopReviewList />
					<WorkshopReviewSettingsForm canEdit={canEditSettings} />
				</>
			)}
		</>
	);
}
