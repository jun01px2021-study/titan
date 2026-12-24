import { Tf2LoadoutPage } from "@/components/tf2/loadouts/loadout-page";
import { LoadoutBrowseTab } from "@/components/tf2/loadouts/loadout-tabs";
import { loadoutSeo } from "@/config/loadout-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(loadoutSeo("browse"));

export default function BrowseLoadoutsPage() {
	return (
		<Tf2LoadoutPage at="browse">
			<LoadoutBrowseTab />
		</Tf2LoadoutPage>
	);
}
