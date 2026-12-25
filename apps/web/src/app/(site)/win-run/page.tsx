import type { Metadata } from "next";

import { WinRunPage } from "@/components/win-run/win-run-page";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = {
	...NOINDEX,
	description:
		"Start a win run on Titan servers: every round and MvM mission you win raises the reward, until you have lost too often.",
	title: "Win run",
};

/** /win-run: the signed-in player's win run (#213). */
export default function Page() {
	return <WinRunPage />;
}
