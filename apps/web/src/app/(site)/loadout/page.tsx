import type { Route } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { HashForward } from "@/components/core/hash-forward";
import { LoadoutManager } from "@/components/inventory/loadout-manager";
import {
	linkIn,
	type SearchParams,
} from "@/components/inventory/shared-loadout/asked-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { LoadoutSwitch } from "@/components/tf2/loadout-switch";
import { loadoutHref } from "@/components/tf2/loadouts/loadout-payload";
import { Tf2BuilderTab } from "@/components/tf2/tf2-builder-tab";
import { ValveNotice } from "@/components/tf2/valve-notice";
import { LOADOUT_PAGES, loadoutSeo } from "@/config/loadout-pages";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata = pageMetadata(loadoutSeo("titan"));

/** The site look moved from the Game part to the Website part (#933). */
const MOVED = { look: `${LOADOUT_PAGES.site.path}#look` };

export default async function LoadoutPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	const me = await getMe();
	// Items somebody tried on before they signed in are not lost: they open on
	// a page of their own, where they can be worn or saved.
	const tried = me ? linkIn(await searchParams) : null;
	if (tried?.kit) {
		redirect(loadoutHref(tried) as Route);
	}
	return (
		<PageContainer>
			<HashForward moved={MOVED} />
			<PageHeader
				actions={<LoadoutSwitch at="titan" />}
				description={
					me
						? "What you use on the Titan servers. Every in-game slot follows the preset (A–H) you pick; your look on the site is in Website."
						: "Try any TF2 item on any class and share the result. Sign in to wear it on the Titan servers."
				}
				title="Loadout"
			/>
			{me ? (
				<LoadoutManager />
			) : (
				<>
					<div className="max-sm:min-h-[85svh]">
						<Suspense>
							<Tf2BuilderTab />
						</Suspense>
					</div>
					<ValveNotice />
				</>
			)}
		</PageContainer>
	);
}
