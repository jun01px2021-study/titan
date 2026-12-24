"use client";

import {
	ALL_SERVERS_KEY,
	type ServerConfig,
} from "@hype/contracts/staff-server-configs";

import { SubNav } from "@/components/site/sub-nav";

import { BackToTemplates } from "../templates/back-to-templates";
import { ALL_SERVERS_TABS } from "../templates/template-tabs";
import { ConfigDetailsPanel } from "./config-details-panel";
import { editPart } from "./config-draft";
import { ConfigFrame, ConfigLoader } from "./config-frame";
import { PartPanel } from "./part-panel";
import { useConfigDraft } from "./use-config-draft";

type Tab = "plugins" | "settings";

function AllServersEditor({
	canEdit,
	config,
	tab,
}: {
	canEdit: boolean;
	config: ServerConfig;
	tab: Tab;
}) {
	const edit = useConfigDraft(config);
	return (
		<ConfigFrame
			actions={<BackToTemplates />}
			aside={
				tab === "plugins" ? (
					<ConfigDetailsPanel canEdit={canEdit} edit={edit} isPack={false} />
				) : null
			}
			canEdit={canEdit}
			config={config}
			edit={edit}
			noun="page"
			tabs={<SubNav items={ALL_SERVERS_TABS} label="All servers" />}
			title="All servers"
		>
			<PartPanel
				canEdit={canEdit}
				hint="Every server starts from this. Its template, a game mode, its exceptions or a single map can change it."
				onChange={(part) => edit.edit((d) => editPart(d, null, () => part))}
				part={edit.draft}
				show={tab}
				target="all servers"
			/>
		</ConfigFrame>
	);
}

/** The base template: what every server has, one tab per thing. */
export function AllServersPage({
	canEdit,
	tab,
}: {
	canEdit: boolean;
	tab: Tab;
}) {
	return (
		<ConfigLoader back={<BackToTemplates />} configKey={ALL_SERVERS_KEY}>
			{(config) => (
				<AllServersEditor canEdit={canEdit} config={config} tab={tab} />
			)}
		</ConfigLoader>
	);
}
