import type { WardrobeResponse } from "@hype/contracts/wardrobe";
import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";

import { HashForward } from "@/components/core/hash-forward";
import { LoadoutManager } from "@/components/inventory/loadout-manager";
import { SiteLook } from "@/components/loadout/site-look";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { LoadoutSwitch } from "@/components/tf2/loadout-switch";
import {
	LoadoutBrowseTab,
	MyLoadoutsTab,
} from "@/components/tf2/loadouts/loadout-tabs";
import {
	type LoadoutView,
	LoadoutViews,
	MINE_HREF,
	parseLoadoutView,
} from "@/components/tf2/loadouts/loadout-views";
import { Tf2BuilderTab } from "@/components/tf2/tf2-builder-tab";
import { ValveNotice } from "@/components/tf2/valve-notice";
import { WardrobeView } from "@/components/wardrobe/wardrobe-view";
import { ENV } from "@/env";
import { apiGetForPage } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	...NOINDEX,
	description:
		"Your loadout: what you wear on the site and in game, and the stances, taunts, avatars and unusual effects you earn by playing.",
	title: "Loadout",
};

/** The site look moved from the Titan part to the Site part (#933). */
const MOVED = { look: "/loadout?tab=site#look" };

/**
 * One view of the TF2 half. The builder and Browse need no account (a
 * loadout lives in its link, and public loadouts are public); My loadouts
 * is the viewer's own, so it asks for sign-in.
 */
async function tf2View(view: LoadoutView): Promise<ReactNode> {
	if (view === "browse") {
		return <LoadoutBrowseTab />;
	}
	if (view === "build") {
		return <Tf2BuilderTab />;
	}
	return (await getMe()) ? (
		<MyLoadoutsTab />
	) : (
		<SignInRequired callbackURL={MINE_HREF} title="Sign in to keep loadouts" />
	);
}

export default async function LoadoutPage({
	searchParams,
}: {
	searchParams: Promise<{
		tab?: string | string[];
		view?: string | string[];
	}>;
}) {
	const { tab, view } = await searchParams;
	if (tab === "cosmetics") {
		// The catalogue, what the viewer owns and their goal.
		const initial = await apiGetForPage<WardrobeResponse>("/api/wardrobe");
		// The live 3D figures need the converted models, which exist only where
		// TF2_ASSETS_DIR points at them (development); everywhere else the tiles
		// keep their pictures and three.js is never loaded.
		return (
			<PageContainer>
				<PageHeader
					actions={<LoadoutSwitch at="cosmetics" />}
					title="Loadout"
				/>
				<WardrobeView initial={initial} live3d={Boolean(ENV.TF2_ASSETS_DIR)} />
			</PageContainer>
		);
	}
	if (tab === "tf2") {
		const at = parseLoadoutView(view);
		return (
			<PageContainer>
				<PageHeader actions={<LoadoutSwitch at="tf2" />} title="Loadout" />
				<LoadoutViews at={at} className="pb-4" />
				<Suspense>{await tf2View(at)}</Suspense>
				<ValveNotice />
			</PageContainer>
		);
	}
	const me = await getMe();
	if (tab === "site") {
		return (
			<PageContainer>
				<PageHeader
					actions={<LoadoutSwitch at="site" />}
					description="Everything you wear and own on titan.tf: your look, your wallet, your page background and Titan+ perks. The same in every preset."
					title="Loadout"
				/>
				{me ? (
					<SiteLook />
				) : (
					<SignInRequired
						callbackURL="/loadout?tab=site"
						description="Sign in to manage your look on the site."
					/>
				)}
			</PageContainer>
		);
	}
	return (
		<PageContainer>
			<HashForward moved={MOVED} />
			<PageHeader
				actions={<LoadoutSwitch at="titan" />}
				description="What you use on the Titan servers. Every in-game slot follows the preset (A–H) you pick; your look on the site is in Site."
				title="Loadout"
			/>
			{me ? (
				<LoadoutManager />
			) : (
				<SignInRequired
					callbackURL="/loadout"
					description="Sign in to manage your loadouts."
				/>
			)}
		</PageContainer>
	);
}
