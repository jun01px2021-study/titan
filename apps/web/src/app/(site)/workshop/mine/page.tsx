import type { Metadata } from "next";

import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import {
	type SearchParams,
	WorkshopBrowser,
} from "@/components/workshop/workshop-browser";
import { WORKSHOP_PAGES } from "@/config/workshop-pages";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PAGE = WORKSHOP_PAGES.mine;

export const metadata: Metadata = pageMetadata({ ...PAGE, noindex: true });

export default async function MyWorkshopPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	if (!(await getMe())) {
		return (
			<PageContainer>
				<SignInRequired
					callbackURL={PAGE.path}
					description="Sign in with Steam to see what you sent to the workshop."
				/>
			</PageContainer>
		);
	}
	return <WorkshopBrowser mine searchParams={searchParams} />;
}
