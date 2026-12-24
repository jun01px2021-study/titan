import type { HelpersOverview } from "@hype/contracts/helpers";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import type { UserHit } from "@/components/core/types";
import { HelpersView } from "@/components/helpers/helpers-view";
import { apiGetOrNull } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = {
	...NOINDEX,
	description:
		"Say who helped you when you were new, and see your own helper level.",
	title: "Helpers",
};

export default async function HelpersPage() {
	const data =
		await apiGetOrNull<HelpersOverview<UserHit>>("/api/core/helpers");
	if (!data) {
		redirect("/login?callbackURL=/helpers");
	}
	return <HelpersView initial={data} />;
}
