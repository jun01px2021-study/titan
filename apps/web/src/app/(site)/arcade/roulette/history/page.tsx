import type { Metadata } from "next";
import { Suspense } from "react";

import { RouletteHistory } from "@/components/casino/roulette/roulette-history";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every roulette round on Titan: the winning number, how many players bet, how many lucky coins were on the board and what the table paid.",
	path: "/arcade/roulette/history",
	title: "Roulette history",
});

export default function RouletteHistoryPage() {
	// The history reads which rounds to show from the URL.
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Roulette", path: "/arcade/roulette" },
					{ name: "History", path: "/arcade/roulette/history" },
				])}
			/>
			<Suspense>
				<RouletteHistory />
			</Suspense>
		</>
	);
}
