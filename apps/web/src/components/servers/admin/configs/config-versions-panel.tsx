"use client";

import {
	CONFIG_VERSIONS_KEPT,
	type ServerConfig,
} from "@hype/contracts/staff-server-configs";
import { useMutation, useQuery } from "@tanstack/react-query";

import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	CONFIGS_API,
	configVersionsQuery,
	useKeepConfig,
} from "./config-queries";
import { VersionsPanel } from "./versions-panel";

/** The saved versions of all servers, a game mode or a server's exceptions. */
export function ConfigVersionsPanel({
	blocked,
	canEdit,
	config,
	onRestored,
}: {
	blocked: boolean;
	canEdit: boolean;
	config: ServerConfig;
	onRestored: (config: ServerConfig) => void;
}) {
	const keep = useKeepConfig();
	const versions = useQuery(configVersionsQuery(config.key));
	const restore = useMutation({
		mutationFn: (version: number) =>
			api.post<ServerConfig>(`${CONFIGS_API}/${config.key}/restore`, {
				revision: config.revision,
				version,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not go back to that version")),
		onSuccess: (saved, version) => {
			onRestored(saved);
			keep(saved);
			toast.success(`Back to version ${version}`);
		},
	});
	return (
		<VersionsPanel
			blocked={blocked}
			busy={restore.isPending}
			canEdit={canEdit}
			current={config.revision}
			kept={CONFIG_VERSIONS_KEPT}
			onRestore={(version) => restore.mutate(version)}
			restoreText="Its plugins and settings are saved as a new version, and servers get them at their next map change."
			versions={versions}
		/>
	);
}
