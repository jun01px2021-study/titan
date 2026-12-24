import type { Metadata } from "next";
import { Suspense } from "react";

import { BlackjackHistory } from "@/components/casino/blackjack/blackjack-history";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every blackjack round on Titan: the dealer's hand, how many players sat at the table, how many lucky coins they bet and what the table paid.",
	path: "/arcade/blackjack/history",
	title: "Blackjack history",
});

export default function BlackjackHistoryPage() {
	// The history reads which rounds to show from the URL.
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Blackjack", path: "/arcade/blackjack" },
					{ name: "History", path: "/arcade/blackjack/history" },
				])}
			/>
			<Suspense>
				<BlackjackHistory />
			</Suspense>
		</>
	);
}
