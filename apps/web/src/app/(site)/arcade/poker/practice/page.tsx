import type { Metadata } from "next";

import { PracticeTable } from "@/components/casino/poker/practice-table";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Learn Texas hold'em alone against five bots, with free practice coins, no clock and the same rules as at Titan's poker tables.",
	path: "/arcade/poker/practice",
	title: "Poker practice",
});

export default function PokerPracticePage() {
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Poker", path: "/arcade/poker" },
					{ name: "Practice", path: "/arcade/poker/practice" },
				])}
			/>
			<PracticeTable />
		</>
	);
}
