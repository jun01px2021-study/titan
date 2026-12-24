import { HashForward } from "@/components/core/hash-forward";
import { LoadoutManager } from "@/components/inventory/loadout-manager";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { LoadoutSwitch } from "@/components/tf2/loadout-switch";
import { LOADOUT_PAGES, loadoutSeo } from "@/config/loadout-pages";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata = pageMetadata(loadoutSeo("titan"));

/** The site look moved from the Game part to the Website part (#933). */
const MOVED = { look: `${LOADOUT_PAGES.site.path}#look` };

export default async function LoadoutPage() {
	const me = await getMe();
	return (
		<PageContainer>
			<HashForward moved={MOVED} />
			<PageHeader
				actions={<LoadoutSwitch at="titan" />}
				description="What you use on the Titan servers. Every in-game slot follows the preset (A–H) you pick; your look on the site is in Website."
				title="Loadout"
			/>
			{me ? (
				<LoadoutManager />
			) : (
				<SignInRequired
					callbackURL={LOADOUT_PAGES.titan.path}
					description="Sign in to manage your loadouts."
				/>
			)}
		</PageContainer>
	);
}
