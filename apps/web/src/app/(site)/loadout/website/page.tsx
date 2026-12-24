import { SiteLook } from "@/components/loadout/site-look";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { LoadoutSwitch } from "@/components/tf2/loadout-switch";
import { LOADOUT_PAGES, loadoutSeo } from "@/config/loadout-pages";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata = pageMetadata(loadoutSeo("site"));

/** The Loadout's Website part: how the player looks on titan.tf (#933). */
export default async function LoadoutSitePage() {
	const me = await getMe();
	return (
		<PageContainer>
			<PageHeader
				actions={<LoadoutSwitch at="site" />}
				description={`${LOADOUT_PAGES.site.description} The same in every preset.`}
				title="Loadout"
			/>
			{me ? (
				<SiteLook />
			) : (
				<SignInRequired
					callbackURL={LOADOUT_PAGES.site.path}
					description="Sign in to manage your look on the site."
				/>
			)}
		</PageContainer>
	);
}
