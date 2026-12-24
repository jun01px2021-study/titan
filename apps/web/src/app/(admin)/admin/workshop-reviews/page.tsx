import type { Metadata } from "next";

import { WorkshopReviewsRoute } from "@/components/admin/workshop-reviews/reviews-route";
import { WORKSHOP_REVIEW_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = {
	title: WORKSHOP_REVIEW_PAGES.submissions.title,
};

/** Staff votes on Workshop submissions, missions and balance changes (mod+). */
export default function WorkshopReviewsPage() {
	return <WorkshopReviewsRoute tab="submissions" />;
}
