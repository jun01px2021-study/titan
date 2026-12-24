import type { Metadata } from "next";
import { Suspense } from "react";

import { PokerHistory } from "@/components/casino/poker/poker-history";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every poker hand on Titan: the cards on the table, how many players were dealt in and how many lucky coins were in the pot.",
	path: "/arcade/poker/history",
	title: "Poker history",
});

export default function PokerHistoryPage() {
	// The history reads which hands to show from the URL.
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Poker", path: "/arcade/poker" },
					{ name: "History", path: "/arcade/poker/history" },
				])}
			/>
			<Suspense>
				<PokerHistory />
			</Suspense>
		</>
	);
}
