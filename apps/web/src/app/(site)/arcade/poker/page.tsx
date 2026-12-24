import type { PokerView } from "@hype/contracts/poker";
import { isPokerTable } from "@hype/contracts/poker-rules";
import type { Metadata } from "next";

import { PokerGame } from "@/components/casino/poker/poker-game";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Play Texas hold'em with lucky coins earned on Titan's TF2 servers: three tables by stake, up to six players at each and a provably fair deck for every hand.",
	path: "/arcade/poker",
	title: "Poker",
});

export default async function PokerPage({
	searchParams,
}: {
	searchParams: Promise<{ table?: string | string[] }>;
}) {
	const { table } = await searchParams;
	const initial = await apiGetOrNull<PokerView>("/api/casino/poker", {
		table: isPokerTable(table) ? table : "scrap",
	});
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Poker", path: "/arcade/poker" },
				])}
			/>
			<PokerGame initial={initial} />
		</>
	);
}
