import type { WardrobeResponse } from "@hype/contracts/wardrobe";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { LoadoutSwitch } from "@/components/tf2/loadout-switch";
import { WardrobeView } from "@/components/wardrobe/wardrobe-view";
import { loadoutSeo } from "@/config/loadout-pages";
import { ENV } from "@/env";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(loadoutSeo("cosmetics"));

/** The Loadout's Cosmetics part: the catalogue, what the viewer owns and their goal. */
export default async function LoadoutCosmeticsPage() {
	const initial = await apiGetForPage<WardrobeResponse>("/api/wardrobe");
	// The live 3D figures need the converted models, which exist only where
	// TF2_ASSETS_DIR points at them (development); everywhere else the tiles
	// keep their pictures and three.js is never loaded.
	return (
		<PageContainer>
			<PageHeader actions={<LoadoutSwitch at="cosmetics" />} title="Loadout" />
			<WardrobeView initial={initial} live3d={Boolean(ENV.TF2_ASSETS_DIR)} />
		</PageContainer>
	);
}
