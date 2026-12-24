import { ART_PATH } from "@hype/contracts/art-pieces";

import { ArtPanels } from "@/components/inventory/art/art-page";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata = pageMetadata({
	description: "Your art pieces: put nine together and finish the artwork.",
	noindex: true,
	path: ART_PATH,
	title: "Art",
});

/** /collection/art (#301): the jigsaws of the viewer's art pieces. */
export default async function CollectionArtPage() {
	const me = await getMe();
	return (
		<PageContainer>
			<PageHeader
				description="Art pieces drop at the end of a round and from finished MvM missions. Put all nine of an artwork together to frame it."
				title="Art"
			/>
			<div className="space-y-6">
				{me ? null : (
					<SignInRequired
						callbackURL={ART_PATH}
						description="Sign in to see your own art pieces."
					/>
				)}
				<ArtPanels signedIn={me !== null} />
			</div>
		</PageContainer>
	);
}
