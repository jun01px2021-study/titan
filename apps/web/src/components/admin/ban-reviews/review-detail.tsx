"use client";

import { hasRole } from "@hype/auth/role-rank";
import type { BanReviewDetail } from "@hype/contracts/ban-reviews";
import { useQuery } from "@tanstack/react-query";

import { Panel } from "@/components/admin/kit/surface";
import { ViewerDate } from "@/components/core/viewer-date";
import { PageHeader } from "@/components/site/page-header";

import { ReviewPills } from "./review-bits";
import { ReviewBody } from "./review-body";
import { reviewQuery } from "./use-ban-reviews";

/** One case on its own page, where links and notifications lead. */
export function BanReviewDetailView({
	initial,
	viewerRole,
}: {
	initial: BanReviewDetail;
	viewerRole: string;
}) {
	const { data } = useQuery({
		...reviewQuery(initial.id),
		initialData: initial,
	});
	const review = data ?? initial;
	return (
		<>
			<PageHeader
				badge={<ReviewPills review={review} />}
				description={
					review.status === "open" ? (
						<>
							Opened <ViewerDate at={review.createdAt} />. Goes to root if still
							open after <ViewerDate at={review.dueAt} />; the ban stays
							meanwhile.
						</>
					) : (
						<>
							Decided <ViewerDate at={review.decidedAt ?? review.createdAt} />.
						</>
					)
				}
				title={`Ban review: ${review.player.name}`}
			/>
			<Panel>
				<h2 className="sr-only">The case</h2>
				<ReviewBody
					review={review}
					root={hasRole(viewerRole, "root")}
					votesOpen
				/>
			</Panel>
		</>
	);
}
