"use client";

import type { SponsoredServerPanel } from "@hype/contracts/sponsored-server-panel";
import { useQuery } from "@tanstack/react-query";

import { SponsoredChangesPanel } from "./changes-panel";
import { SponsoredCoAdminsPanel } from "./co-admins-panel";
import { SponsoredMachinePanel } from "./machine-panel";
import { SponsoredMapsPanel } from "./maps-panel";
import { sponsoredPanelQuery } from "./panel-queries";
import { SponsoredPluginsPanel } from "./plugins-panel";
import { SponsoredSettingsPanel } from "./settings-panel";
import { SponsoredTemplatePanel } from "./template-panel";

/** The panel of one sponsored server, for its owner and co-admins (#672). */
export function SponsoredPanel({ initial }: { initial: SponsoredServerPanel }) {
	const { data: server } = useQuery({
		...sponsoredPanelQuery(initial.id),
		initialData: initial,
	});
	return (
		<div className="space-y-5">
			<SponsoredMachinePanel server={server} />
			<SponsoredTemplatePanel server={server} />
			<SponsoredSettingsPanel server={server} />
			<SponsoredMapsPanel serverId={server.id} />
			<SponsoredPluginsPanel serverId={server.id} />
			<SponsoredCoAdminsPanel server={server} />
			<SponsoredChangesPanel changes={server.changes} />
		</div>
	);
}
