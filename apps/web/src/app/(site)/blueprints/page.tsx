import type { Blueprints } from "@hype/contracts/blueprints";

import { BlueprintsPage } from "@/components/blueprints/blueprints-page";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata = pageMetadata({
	description:
		"Craft items out of items you own. Every blueprint shows what goes in and what comes out, and asks before anything is used up.",
	path: "/blueprints",
	title: "Blueprints",
});

export default async function Page() {
	const [me, { blueprints }] = await Promise.all([
		getMe(),
		apiGet<Blueprints>("/api/blueprints"),
	]);
	return <BlueprintsPage blueprints={blueprints} signedIn={me !== null} />;
}
