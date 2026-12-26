"use client";

import type { WorkshopReviewDetail } from "@hype/contracts/workshop-reviews";
import { useQuery } from "@tanstack/react-query";

import { Person } from "@/components/admin/kit/person";
import { Panel } from "@/components/admin/kit/surface";
import { ViewerDate } from "@/components/core/viewer-date";
import { PageHeader } from "@/components/site/page-header";

import { ReviewPills } from "./review-bits";
import { ReviewBody } from "./review-body";
import { reviewQuery } from "./review-query";

/** One vote on its own page, where links and notifications lead. */
export function WorkshopReviewDetailView({
	initial,
}: {
	initial: WorkshopReviewDetail;
}) {
	const { data } = useQuery({
		...reviewQuery(initial.id),
		initialData: initial,
	});
	const review = data ?? initial;
	const { creator } = review;
	return (
		<>
			<PageHeader
				badge={<ReviewPills review={review} />}
				description={
					review.status === "open" ? (
						<>
							Opened <ViewerDate at={review.createdAt} />. Goes to root if still
							open after <ViewerDate at={review.dueAt} />; nothing goes live
							meanwhile.
						</>
					) : (
						<>
							Decided <ViewerDate at={review.decidedAt ?? review.createdAt} />.
						</>
					)
				}
				title={review.title}
			/>
			<Panel className="grid gap-5">
				{creator ? (
					<Person
						avatar={creator.avatar}
						id={creator.id}
						name={creator.name}
						steamId={creator.steamId}
						sub="Made it"
					/>
				) : null}
				<ReviewBody review={review} votesOpen />
			</Panel>
		</>
	);
}
