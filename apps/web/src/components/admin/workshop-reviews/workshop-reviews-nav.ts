import { VoteIcon } from "lucide-react";
import type { Route } from "next";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the votes on Workshop submissions, missions and
 * balance changes (titantf/titan#1824) and of the community votes to review
 * (#393); its count adds up both. Plain data with no client code, so server
 * components can read the nav too.
 */
export const WORKSHOP_REVIEWS_NAV_ITEM: AdminNavItem = {
	description: "Vote on Workshop items and balance changes",
	href: "/admin/workshop-reviews",
	icon: VoteIcon,
	keywords: "workshop reviews",
	minRole: "mod",
	queue: ["workshopReviews", "communityVotes"],
	title: "Workshop votes",
};

/** One vote. */
export const workshopReviewHref = (id: string) =>
	`/admin/workshop-reviews/${id}` as Route;
