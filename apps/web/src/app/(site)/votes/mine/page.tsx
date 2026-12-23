import type { Metadata } from "next";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { MyVotesTable } from "@/components/workshop/my-votes";
import type { MyVotesPage } from "@/components/workshop/types";
import { NewVoteLink, VotesTabs } from "@/components/workshop/votes-tabs";
import { VOTES_PAGES } from "@/config/workshop-pages";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PAGE = VOTES_PAGES.mine;

export const metadata: Metadata = pageMetadata({ ...PAGE, noindex: true });

/** The votes you created. */
export default async function MyVotes() {
	const me = await getMe();
	// A failed first page renders the client's retryable error state.
	const initial = me
		? await apiGet<MyVotesPage>("/api/workshop/votes/mine", {
				limit: 50,
			}).catch(() => null)
		: null;
	return (
		<PageContainer>
			<VotesTabs />
			<PageHeader
				actions={<NewVoteLink />}
				description={PAGE.description}
				title={PAGE.title}
			/>
			{me ? (
				<MyVotesTable initial={initial} />
			) : (
				<SignInRequired callbackURL={PAGE.path} />
			)}
		</PageContainer>
	);
}
