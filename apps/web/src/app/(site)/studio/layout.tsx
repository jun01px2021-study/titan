import type { ReactNode } from "react";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { StudioTabs } from "@/components/tf2/studio-tabs";
import { ValveNotice } from "@/components/tf2/valve-notice";

/**
 * Studio: the film maker (/studio/film), the HUD builder (/studio/hud, the
 * old /hud) and the MvM Mission Maker (/studio/missions, #919) as tabs of one
 * page under one header (#742). /studio itself has no page: it redirects to
 * the film tab (next.config.ts), and the old /sfm addresses lead here
 * (lib/legacy-redirects.ts, #1293).
 */
export default function StudioLayout({ children }: { children: ReactNode }) {
	return (
		<PageContainer>
			<StudioTabs />
			<PageHeader title="Studio" />
			{children}
			<ValveNotice />
		</PageContainer>
	);
}
