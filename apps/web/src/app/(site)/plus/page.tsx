import type { Metadata } from "next";

import { PlusView } from "@/components/commerce/plus-view";
import type { PlusPage } from "@/components/commerce/types";
import { BRAND_CARD_STILLS } from "@/components/items/brand-cards/spec";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"titan.tf runs on Titan+ subscriptions, not donations. Subscribers keep the Team Fortress 2 servers running and get perks in game and on the website.",
	image: {
		alt: "Titan+ Access Pass",
		height: 403,
		url: BRAND_CARD_STILLS.plus,
		width: 640,
	},
	path: "/plus",
	title: "Titan+",
});

export default async function PlusPageRoute({
	searchParams,
}: {
	searchParams: Promise<{ tab?: string | string[] }>;
}) {
	const { tab } = await searchParams;
	const initial = await apiGetOrNull<PlusPage>("/api/commerce/plus").catch(
		() => null
	);
	return (
		<>
			<JsonLd data={breadcrumbList([{ name: "Titan+", path: "/plus" }])} />
			<PlusView
				initial={initial}
				// Members: Your perks unless the plan is asked for.
				initialTab={tab === "plan" ? "plan" : "perks"}
			/>
		</>
	);
}
