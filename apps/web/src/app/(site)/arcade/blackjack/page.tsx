import type { BlackjackView } from "@hype/contracts/blackjack";
import { isBlackjackTable } from "@hype/contracts/blackjack-rules";
import type { Metadata } from "next";

import { BlackjackGame } from "@/components/casino/blackjack/blackjack-game";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Play blackjack with lucky coins earned on Titan's TF2 servers: three tables by stake, up to seven players against the dealer and a provably fair deck for every round.",
	path: "/arcade/blackjack",
	title: "Blackjack",
});

export default async function BlackjackPage({
	searchParams,
}: {
	searchParams: Promise<{ table?: string | string[] }>;
}) {
	const { table } = await searchParams;
	const initial = await apiGetOrNull<BlackjackView>("/api/casino/blackjack", {
		table: isBlackjackTable(table) ? table : "scrap",
	});
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Blackjack", path: "/arcade/blackjack" },
				])}
			/>
			<BlackjackGame initial={initial} />
		</>
	);
}
