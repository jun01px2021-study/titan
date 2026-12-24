import { SignInRequired } from "@/components/site/sign-in-required";
import { Tf2LoadoutPage } from "@/components/tf2/loadouts/loadout-page";
import { MyLoadoutsTab } from "@/components/tf2/loadouts/loadout-tabs";
import { LOADOUT_PAGES, loadoutSeo } from "@/config/loadout-pages";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata = pageMetadata(loadoutSeo("mine"));

/** My loadouts is the viewer's own, so it asks for sign-in. */
export default async function MyLoadoutsPage() {
	const me = await getMe();
	return (
		<Tf2LoadoutPage at="mine">
			{me ? (
				<MyLoadoutsTab />
			) : (
				<SignInRequired
					callbackURL={LOADOUT_PAGES.mine.path}
					title="Sign in to keep loadouts"
				/>
			)}
		</Tf2LoadoutPage>
	);
}
