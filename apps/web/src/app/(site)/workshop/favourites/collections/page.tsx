import type { Metadata } from "next";

import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import {
	FavouritesBrowser,
	type SearchParams,
} from "@/components/workshop/favourites-browser";
import { FAVOURITES_PAGES } from "@/config/workshop-pages";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PAGE = FAVOURITES_PAGES.collections;

export const metadata: Metadata = pageMetadata({ ...PAGE, noindex: true });

export default async function FavouriteCollectionsPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	if (!(await getMe())) {
		return (
			<PageContainer>
				<SignInRequired
					callbackURL={PAGE.path}
					description="Sign in with Steam to see the submissions and collections you favourited."
				/>
			</PageContainer>
		);
	}
	return <FavouritesBrowser searchParams={searchParams} tab="collections" />;
}
