import type { Metadata } from "next";

import { WorkshopReviewsRoute } from "@/components/admin/workshop-reviews/reviews-route";
import { WORKSHOP_REVIEW_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = { title: WORKSHOP_REVIEW_PAGES.votes.title };

/** Community votes waiting for review, oldest first (mod+, #393). */
export default function CommunityVoteQueuePage() {
	return <WorkshopReviewsRoute tab="votes" />;
}
