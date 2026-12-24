import type { Metadata } from "next";

import { ColouredGemsView } from "@/components/commerce/coloured-gems/coloured-gems-view";
import { bankSeo } from "@/config/bank-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(bankSeo("colouredGems"));

/** /bank/coloured-gems: the player's red, blue, green and yellow gems. */
export default function ColouredGemsPage() {
	return <ColouredGemsView />;
}
