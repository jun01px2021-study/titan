import type { RhythmView } from "@hype/contracts/rhythm";
import type { Metadata } from "next";

import { RhythmGame } from "@/components/casino/rhythm/rhythm-game";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Hit the notes on the beat in four lanes for 40 seconds, with the sounds of Team Fortress 2. Practice for free or play for lucky coins on Titan.",
	path: "/arcade/rhythm",
	title: "Hold the Beat",
});

export default async function RhythmPage() {
	const initial = await apiGetOrNull<RhythmView>("/api/casino/rhythm");
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Hold the Beat", path: "/arcade/rhythm" },
				])}
			/>
			<RhythmGame initial={initial} />
		</>
	);
}
