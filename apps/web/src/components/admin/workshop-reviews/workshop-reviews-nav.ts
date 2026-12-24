import { VoteIcon } from "lucide-react";
import type { Route } from "next";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the votes on Workshop submissions, missions and
 * balance changes (titantf/titan#1824). Plain data with no client code, so
 * server components can read the nav too.
 */
export const WORKSHOP_REVIEWS_NAV_ITEM: AdminNavItem = {
	description: "Staff votes on Workshop submissions and balance changes",
	href: "/admin/workshop-reviews",
	icon: VoteIcon,
	minRole: "mod",
	queue: "workshopReviews",
	title: "Workshop reviews",
};

/** One vote. */
export const workshopReviewHref = (id: string) =>
	`/admin/workshop-reviews/${id}` as Route;
