import type { BingoView } from "@hype/contracts/bingo";
import type { Metadata } from "next";

import { BingoGame } from "@/components/casino/bingo/bingo-game";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Play bingo with the Titan TF2 community: a draw every half hour, one free card each time, and a pot of lucky coins for the first line and the first full card.",
	path: "/arcade/bingo",
	title: "Bingo",
});

export default async function BingoPage() {
	const initial = await apiGetOrNull<BingoView>("/api/casino/bingo");
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Bingo", path: "/arcade/bingo" },
				])}
			/>
			<BingoGame initial={initial} />
		</>
	);
}
