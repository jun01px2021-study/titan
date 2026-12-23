import type { Metadata } from "next";
import { Suspense } from "react";

import { LotteryGame } from "@/components/casino/lottery-game";
import {
	CurrentLotteryComments,
	CurrentLotteryPlayers,
} from "@/components/casino/lottery-players";
import type { LotteryView } from "@/components/casino/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"The weekly Titan lottery: one lucky coin per ticket, a pot of items from players and coinflip house cuts, drawn every Sunday. See the pot, items and countdown.",
	path: "/arcade/lottery",
	title: "Lottery",
});

export default async function LotteryPage() {
	const initial = await apiGetOrNull<LotteryView>("/api/casino/lottery");
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Lottery", path: "/arcade/lottery" },
				])}
			/>
			<LotteryGame initial={initial} />
			<Suspense>
				<CurrentLotteryPlayers initial={initial} />
			</Suspense>
			<CurrentLotteryComments initial={initial} />
		</>
	);
}
