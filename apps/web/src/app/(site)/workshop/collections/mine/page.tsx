import type { Metadata } from "next";

import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import {
	CollectionsBrowser,
	type SearchParams,
} from "@/components/workshop/collections-browser";
import { COLLECTIONS_PAGES } from "@/config/workshop-pages";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PAGE = COLLECTIONS_PAGES.mine;

export const metadata: Metadata = pageMetadata({ ...PAGE, noindex: true });

export default async function MyCollectionsPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	if (!(await getMe())) {
		return (
			<PageContainer>
				<SignInRequired
					callbackURL={PAGE.path}
					description="Sign in with Steam to see and manage your collections."
				/>
			</PageContainer>
		);
	}
	return <CollectionsBrowser mine searchParams={searchParams} />;
}
