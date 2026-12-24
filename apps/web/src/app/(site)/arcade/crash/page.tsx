import type { CrashView } from "@hype/contracts/crash";
import { isCrashTable } from "@hype/contracts/crash-rules";
import type { Metadata } from "next";

import { CrashGame } from "@/components/casino/crash/crash-game";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Play crash with lucky coins earned on Titan's TF2 servers: a multiplier that climbs until it crashes, three tables by stake and one provably fair round for everybody at the table.",
	path: "/arcade/crash",
	title: "Crash",
});

export default async function CrashPage({
	searchParams,
}: {
	searchParams: Promise<{ table?: string | string[] }>;
}) {
	const { table } = await searchParams;
	const initial = await apiGetOrNull<CrashView>("/api/casino/crash", {
		table: isCrashTable(table) ? table : "scrap",
	});
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Crash", path: "/arcade/crash" },
				])}
			/>
			<CrashGame initial={initial} />
		</>
	);
}
