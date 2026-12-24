import type { Blueprints } from "@hype/contracts/blueprints";

import { BlueprintsPage } from "@/components/blueprints/blueprints-page";
import { lightPools } from "@/components/blueprints/pool";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
	description:
		"Craft items out of items you own, or trade 10 items up for a better one. Every blueprint shows what goes in and what comes out, and asks before anything is used up.",
	path: "/blueprints",
	title: "Blueprints",
});

export default async function Page() {
	const { blueprints } = await apiGet<Blueprints>("/api/blueprints");
	return <BlueprintsPage blueprints={lightPools(blueprints)} />;
}
