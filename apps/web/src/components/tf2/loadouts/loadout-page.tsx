import { type ReactNode, Suspense } from "react";

import { PageContainer, PageHeader } from "@/components/site/page-header";

import { LoadoutSwitch } from "../loadout-switch";
import { ValveNotice } from "../valve-notice";
import { type LoadoutView, LoadoutViews } from "./loadout-views";

/** The frame of the TF2 builder's pages: Build, My loadouts and Browse. */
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
			<Suspense>{children}</Suspense>
			<ValveNotice />
		</PageContainer>
	);
}
