import type { FarmVisit } from "@hype/contracts/farm-world";
import type { Metadata } from "next";

import { FarmVisitView } from "@/components/arcade/farm/farm-visit";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

const apiPath = (steamId: string) =>
	`/api/farm/world/${encodeURIComponent(steamId)}`;

export async function generateMetadata({
	params,
}: PageProps<"/arcade/farm/world/[steamId]">): Promise<Metadata> {
	const { steamId } = await params;
	// The page below reads the same address: one request for both.
	const farm = await apiGetOrNull<FarmVisit>(apiPath(steamId));
	return pageMetadata({
		description: farm
			? `Visit ${farm.player.name}'s farm in Titan Farm and see which crops grow in its beds.`
			: "Visit the farms of other players in Titan Farm.",
		// opengraph-image.tsx next to this page draws the farm's card.
		image: null,
		noindex: true,
		path: farm
			? `/arcade/farm/world/${farm.player.steamId}`
			: "/arcade/farm/world",
		title: farm ? `${farm.player.name}'s farm` : "Farm world",
	});
}

/** One player's farm, to look at. */
export default async function FarmVisitPage({
	params,
}: PageProps<"/arcade/farm/world/[steamId]">) {
	const { steamId } = await params;
	const farm = await apiGetForPage<FarmVisit>(apiPath(steamId));
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Titan Farm", path: "/arcade/farm" },
					{ name: "Farm world", path: "/arcade/farm/world" },
					{
						name: `${farm.player.name}'s farm`,
						path: `/arcade/farm/world/${farm.player.steamId}`,
					},
				])}
			/>
			<FarmVisitView initial={farm} key={farm.player.steamId} />
		</>
	);
}
