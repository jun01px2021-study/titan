import type { WorkshopReviewDetail } from "@hype/contracts/workshop-reviews";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { WorkshopReviewDetailView } from "@/components/admin/workshop-reviews/review-detail";
import { BackLink } from "@/components/site/back-link";
import { PageContainer } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = { title: "Workshop review" };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** One vote: what goes live, every vote and reason, and the vote form (mod+). */
export default async function WorkshopReviewPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const path = `/admin/workshop-reviews/${id}`;
	await requireAdminRole("mod", path);
	if (!OBJECT_ID.test(id)) {
		notFound();
	}
	const review = await apiGetForPage<WorkshopReviewDetail>(
		`/api/admin/workshop-reviews/${id}`,
		undefined,
		{ callbackURL: path }
	);
	return (
		<PageContainer>
			<BackLink href="/admin/workshop-reviews">Workshop reviews</BackLink>
			<WorkshopReviewDetailView initial={review} />
		</PageContainer>
	);
}
