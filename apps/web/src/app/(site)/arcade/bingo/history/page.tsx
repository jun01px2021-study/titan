import type { Metadata } from "next";
import { Suspense } from "react";

import { BingoHistory } from "@/components/casino/bingo/bingo-history";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every bingo draw on Titan: who had the first line and the first full card, how many players had cards and how many lucky coins they won.",
	path: "/arcade/bingo/history",
	title: "Bingo history",
});

export default function BingoHistoryPage() {
	// The history reads which draws to show from the URL.
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Bingo", path: "/arcade/bingo" },
					{ name: "History", path: "/arcade/bingo/history" },
				])}
			/>
			<Suspense>
				<BingoHistory />
			</Suspense>
		</>
	);
}
