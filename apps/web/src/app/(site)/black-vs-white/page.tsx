// Black vs White: a tug of war scored by XP. Staff start it; until then the
// page says that nothing is on.
import type { TugState } from "@hype/contracts/tug-of-war";
import type { Metadata } from "next";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { TugView } from "@/components/tug-of-war/tug-view";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

const TITLE = "Black vs White";
const PATH = "/black-vs-white";

export const metadata: Metadata = pageMetadata({
	description:
		"Black vs White, Titan's tug of war: pick a side, earn XP on the Titan TF2 servers and pull the rope to your end.",
	path: PATH,
	title: TITLE,
});

export default async function BlackVsWhitePage() {
	// A failed first load renders the client's retryable error state.
	const initial = await apiGet<TugState>("/api/tug-of-war").catch(() => null);
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList([{ name: TITLE, path: PATH }])} />
			<PageHeader
				description="Pick a side and play. The XP you earn pulls the rope to your end."
				title={TITLE}
			/>
			<TugView initial={initial} />
		</PageContainer>
	);
}
