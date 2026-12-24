import type { MineState } from "@hype/contracts/mine";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MineGame } from "@/components/arcade/mine/mine-game";
import { MineSignedOut } from "@/components/arcade/mine/mine-signed-out";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetForPage } from "@/lib/api";
import { getFeatureFlags } from "@/lib/feature-flags";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PATH = "/arcade/mine";

export const metadata: Metadata = pageMetadata({
	description:
		"Australium Mine: hit the rock for ore, buy helpers that dig while you are away, and smelt gold bars for credits and XP. An arcade game with no stakes.",
	path: PATH,
	title: "Australium Mine",
});

const CRUMBS = breadcrumbList([
	{ name: "Arcade", path: "/arcade" },
	{ name: "Australium Mine", path: PATH },
]);

export default async function AustraliumMinePage() {
	const [{ mine: open }, me] = await Promise.all([getFeatureFlags(), getMe()]);
	if (!open) {
		notFound();
	}
	if (!me) {
		return (
			<>
				<JsonLd data={CRUMBS} />
				<MineSignedOut callbackURL={PATH} />
			</>
		);
	}
	const mine = await apiGetForPage<MineState>("/api/mine", undefined, {
		callbackURL: PATH,
	});
	return (
		<>
			<JsonLd data={CRUMBS} />
			<MineGame initial={mine} />
		</>
	);
}
