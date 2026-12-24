import type { FishingState } from "@hype/contracts/fishing";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FishingGame } from "@/components/arcade/fishing/fishing-game";
import { FishingSignedOut } from "@/components/arcade/fishing/fishing-signed-out";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetForPage } from "@/lib/api";
import { getFeatureFlags } from "@/lib/feature-flags";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PATH = "/arcade/fishing";

export const metadata: Metadata = pageMetadata({
	description:
		"The Old Pond: cast a line, strike when the float goes under and reel in what took the bait. 24 catches to find, credits and XP for each. Nothing is staked.",
	path: PATH,
	title: "The Old Pond",
});

const CRUMBS = breadcrumbList([
	{ name: "Arcade", path: "/arcade" },
	{ name: "The Old Pond", path: PATH },
]);

export default async function OldPondPage() {
	const [{ fishing: open }, me] = await Promise.all([
		getFeatureFlags(),
		getMe(),
	]);
	if (!open) {
		notFound();
	}
	if (!me) {
		return (
			<>
				<JsonLd data={CRUMBS} />
				<FishingSignedOut callbackURL={PATH} />
			</>
		);
	}
	const pond = await apiGetForPage<FishingState>("/api/fishing", undefined, {
		callbackURL: PATH,
	});
	return (
		<>
			<JsonLd data={CRUMBS} />
			<FishingGame initial={pond} />
		</>
	);
}
