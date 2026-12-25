"use client";

// Data of /admin/ban-reviews that its list, the page of one case and the ban
// appeals share: one case, and sending a vote or root's decision.
import type {
	BanReviewDecideInput,
	BanReviewDetail,
	BanReviewVoteInput,
} from "@hype/contracts/ban-reviews";
import type { Route } from "next";

import { BAN_APPEALS_KEY } from "@/components/admin/ban-appeals/use-ban-appeals";
import { useStaffAnswer } from "@/components/admin/kit/use-staff-answer";
import { api } from "@/lib/api-client";

import { BAN_REVIEWS_KEY } from "./review-bits";

const PATH = "/api/admin/ban-reviews";

export const reviewHref = (id: string) => `/admin/ban-reviews/${id}` as Route;

/** One case; the lists and its own page share the copy. */
export const reviewQuery = (id: string) => ({
	queryFn: () => api.get<BanReviewDetail>(`${PATH}/${id}`),
	queryKey: [...BAN_REVIEWS_KEY, "detail", id],
});

/** Sends a vote or a decision; the appeals show the same vote. */
export const useReviewAnswer = <
	Body extends BanReviewDecideInput | BanReviewVoteInput,
>(
	{ id }: BanReviewDetail,
	path: "decide" | "vote",
	done: (next: BanReviewDetail) => string
) =>
	useStaffAnswer<Body, BanReviewDetail>({
		detailKey: reviewQuery(id).queryKey,
		done,
		path: `${PATH}/${id}/${path}`,
		refresh: [[...BAN_REVIEWS_KEY, "list"], BAN_APPEALS_KEY],
	});
