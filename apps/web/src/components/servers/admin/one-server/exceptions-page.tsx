"use client";

import {
	type ServerConfig,
	serverKey,
} from "@hype/contracts/staff-server-configs";
import { useQuery } from "@tanstack/react-query";

import { ConfigDetailsPanel } from "../configs/config-details-panel";
import { editPart } from "../configs/config-draft";
import { ConfigFrame, ConfigLoader } from "../configs/config-frame";
import { PartPanel } from "../configs/part-panel";
import { useConfigDraft } from "../configs/use-config-draft";
import { templateListQuery } from "../templates/template-queries";
import { BackToServers } from "./back-to-servers";
import { ServerTabs } from "./server-tabs";
import { ServerTitle } from "./server-title";

function ExceptionsEditor({
	canEdit,
	config,
	id,
}: {
	canEdit: boolean;
	config: ServerConfig;
	id: string;
}) {
	const edit = useConfigDraft(config);
	const { data } = useQuery(templateListQuery);
	const server = data?.servers.find((s) => s.id === id);
	return (
		<ConfigFrame
			actions={<BackToServers />}
			aside={
				<ConfigDetailsPanel canEdit={canEdit} edit={edit} isPack={false} />
			}
			canEdit={canEdit}
			config={config}
			edit={edit}
			noun="page"
			tabs={<ServerTabs id={id} />}
			title={server ? <ServerTitle place={server} /> : config.name}
		>
			<PartPanel
				canEdit={canEdit}
				hint="Only what this server does differently. Wins over All servers, its template and its game modes; a single map of a game mode wins over it."
				onChange={(part) => edit.edit((d) => editPart(d, null, () => part))}
				part={edit.draft}
				show="both"
				target="this server's exceptions"
			/>
		</ConfigFrame>
	);
}

/** The exceptions of one game server. */
export function ExceptionsPage({
	canEdit,
	id,
}: {
	canEdit: boolean;
	id: string;
}) {
	return (
		<ConfigLoader back={<BackToServers />} configKey={serverKey(id)}>
			{(config) => (
				<ExceptionsEditor canEdit={canEdit} config={config} id={id} />
			)}
		</ConfigLoader>
	);
}
