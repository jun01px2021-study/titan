import type { RouletteView } from "@hype/contracts/roulette";
import { isRouletteTable } from "@hype/contracts/roulette-rules";
import type { Metadata } from "next";

import { RouletteGame } from "@/components/casino/roulette/roulette-game";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Play roulette with lucky coins earned on Titan's TF2 servers: a wheel with one zero, three tables by stake and one provably fair spin for everybody at the table.",
	path: "/arcade/roulette",
	title: "Roulette",
});

export default async function RoulettePage({
	searchParams,
}: {
	searchParams: Promise<{ table?: string | string[] }>;
}) {
	const { table } = await searchParams;
	const initial = await apiGetOrNull<RouletteView>("/api/casino/roulette", {
		table: isRouletteTable(table) ? table : "scrap",
	});
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Roulette", path: "/arcade/roulette" },
				])}
			/>
			<RouletteGame initial={initial} />
		</>
	);
}
