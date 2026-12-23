import type { Metadata } from "next";

import { GiftShopView } from "@/components/commerce/gift-shop-view";
import type { GiftShop } from "@/components/commerce/types";
import { BRAND_CARD_STILLS } from "@/components/items/brand-cards/spec";
import { itemParam } from "@/components/items/share/shared-item";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Buy a Titan+ gift pass with gems or a gift card with credits and send it to another Titan player, or pick up an EXP pack for bonus XP on the TF2 servers.",
	image: {
		alt: "Titan gift card",
		height: 403,
		url: BRAND_CARD_STILLS.gift,
		width: 640,
	},
	path: "/gifts",
	title: "Gift Shop",
});

const STEAMID64_RE = /^\d{17}$/;

export default async function GiftsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const [initial, query] = await Promise.all([
		apiGetOrNull<GiftShop>("/api/commerce/gifts").catch(() => null),
		searchParams,
	]);
	// "Send a gift" links from a birthday: /gifts?to=<steamId>&occasion=birthday
	const to =
		typeof query.to === "string" && STEAMID64_RE.test(query.to)
			? query.to
			: undefined;
	return (
		<>
			<JsonLd data={breadcrumbList([{ name: "Gift Shop", path: "/gifts" }])} />
			<GiftShopView
				initial={initial ?? undefined}
				item={itemParam(query)}
				occasion={query.occasion === "birthday" ? "birthday" : undefined}
				to={to}
			/>
		</>
	);
}
