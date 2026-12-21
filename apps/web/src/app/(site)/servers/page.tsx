import type { Metadata } from "next";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { ServersPage } from "@/components/servers/servers-page";
import { REGION_SLUGS } from "@/components/servers/utils";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Join Titan's Team Fortress 2 servers in one press: the live server list with your ping, map and player counts, parties looking for players and a random server.",
	path: "/servers",
	title: "Play",
});

export default async function Page({
	searchParams,
}: {
	searchParams: Promise<{
		connect?: string;
		lobby?: string;
		region?: string;
	}>;
}) {
	const { connect, lobby, region } = await searchParams;
	return (
		<>
			<JsonLd data={breadcrumbList([{ name: "Play", path: "/servers" }])} />
			<ServersPage
				connect={connect}
				// The playlist lobby (#994) while it is being built: /servers?lobby=playlists.
				playlists={lobby === "playlists"}
				region={region && REGION_SLUGS.has(region) ? region : ""}
			/>
		</>
	);
}
