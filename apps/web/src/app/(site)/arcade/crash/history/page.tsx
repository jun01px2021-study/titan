import type { Metadata } from "next";
import { Suspense } from "react";

import { CrashHistory } from "@/components/casino/crash/crash-history";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every crash round on Titan: where it crashed, how many players bet, how many lucky coins they bet and what the cash-outs paid.",
	path: "/arcade/crash/history",
	title: "Crash history",
});

export default function CrashHistoryPage() {
	// The history reads which rounds to show from the URL.
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Crash", path: "/arcade/crash" },
					{ name: "History", path: "/arcade/crash/history" },
				])}
			/>
			<Suspense>
				<CrashHistory />
			</Suspense>
		</>
	);
}
