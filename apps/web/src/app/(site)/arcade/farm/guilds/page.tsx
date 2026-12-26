import type {
	GuildLandMap,
	GuildLandMine,
} from "@hype/contracts/farm-guild-land";
import type { FarmRaids } from "@hype/contracts/farm-raid";
import type { Metadata } from "next";

import { GuildLandView } from "@/components/arcade/farm/farm-guild-land";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PATH = "/arcade/farm/guilds";

export const metadata: Metadata = pageMetadata({
	description:
		"Guild land in Titan Farm: a Team Fortress 2 guild buys a plot, grows one big crop, shares the harvest and holds off robot raids with its neighbours.",
	path: PATH,
	title: "Guild land",
});

/** The plots guilds own, and the land of the player's own guild. */
export default async function GuildLandPage() {
	const me = await getMe();
	const [map, raids, mine] = await Promise.all([
		apiGetForPage<GuildLandMap>("/api/farm/guild-land"),
		apiGetForPage<FarmRaids>("/api/farm/raids"),
		me
			? apiGetForPage<GuildLandMine>("/api/farm/guild-land/mine", undefined, {
					callbackURL: PATH,
				})
			: null,
	]);
	return (
		<PageContainer className="space-y-8">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Titan Farm", path: "/arcade/farm" },
					{ name: "Guild land", path: PATH },
				])}
			/>
			<PageHeader
				description="A guild buys a plot and grows one big crop together. You earn credits and XP for every drip you pour."
				title="Guild land"
			/>
			<GuildLandView
				initialMap={map}
				initialRaids={raids}
				mine={mine}
				path={PATH}
			/>
		</PageContainer>
	);
}
