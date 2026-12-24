"use client";

import {
	type ServerTemplate,
	TEMPLATE_VERSIONS_KEPT,
} from "@hype/contracts/staff-server-templates";
import { useMutation, useQuery } from "@tanstack/react-query";

import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { VersionsPanel } from "../configs/versions-panel";
import {
	TEMPLATES_API,
	templateVersionsQuery,
	useKeepTemplate,
} from "./template-queries";

/** The saved versions of a template: every tab of it but the servers. */
export function TemplateVersionsPanel({
	blocked,
	canEdit,
	onRestored,
	template,
}: {
	blocked: boolean;
	canEdit: boolean;
	onRestored: (template: ServerTemplate) => void;
	template: ServerTemplate;
}) {
	const keep = useKeepTemplate();
	const versions = useQuery(templateVersionsQuery(template.id));
	const restore = useMutation({
		mutationFn: (version: number) =>
			api.post<ServerTemplate>(`${TEMPLATES_API}/${template.id}/restore`, {
				revision: template.revision,
				version,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not go back to that version")),
		onSuccess: (saved, version) => {
			onRestored(saved);
			keep(saved);
			toast.success(
				`Back to version ${version}, saved as version ${saved.revision}`
			);
		},
	});
	return (
		<VersionsPanel
			blocked={blocked}
			busy={restore.isPending}
			canEdit={canEdit}
			current={template.revision}
			kept={TEMPLATE_VERSIONS_KEPT}
			onRestore={(version) => restore.mutate(version)}
			restoreText="Its map pool, plugins, settings and game modes are saved as a new version, and its servers get them at their next map change."
			versions={versions}
		/>
	);
}
