import { type ReactNode, Suspense } from "react";

import { PageContainer, PageHeader } from "@/components/site/page-header";

import { LoadoutSwitch } from "../loadout-switch";
import { ValveNotice } from "../valve-notice";
import { type LoadoutView, LoadoutViews } from "./loadout-views";

/** The frame of the Loadout's Builder pages: Build, My loadouts and Browse. */
export function Tf2LoadoutPage({
	at,
	children,
}: {
	at: LoadoutView;
	children: ReactNode;
}) {
	return (
		<PageContainer>
			<PageHeader actions={<LoadoutSwitch at="tf2" />} title="Loadout" />
			<LoadoutViews at={at} className="pb-4" />
			{/* A phone keeps the notice below the screen while the list loads: with
			    few or no loadouts it would jump up and down (#1424). */}
			<div className="max-sm:min-h-[85svh]">
				<Suspense>{children}</Suspense>
			</div>
			<ValveNotice />
		</PageContainer>
	);
}
