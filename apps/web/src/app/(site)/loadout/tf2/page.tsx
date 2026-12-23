import { Tf2LoadoutPage } from "@/components/tf2/loadouts/loadout-page";
import { Tf2BuilderTab } from "@/components/tf2/tf2-builder-tab";
import { loadoutSeo } from "@/config/loadout-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(loadoutSeo("tf2"));

/** The builder needs no account: a loadout lives in its link. */
export default function Tf2BuilderPage() {
	return (
		<Tf2LoadoutPage at="build">
			<Tf2BuilderTab />
		</Tf2LoadoutPage>
	);
}
