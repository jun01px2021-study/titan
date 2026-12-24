"use client";

import type { ServerTemplate } from "@hype/contracts/staff-server-templates";
import { Switch } from "@hype/ui/components/switch";
import { useMutation } from "@tanstack/react-query";
import { useId } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { TEMPLATES_API, useKeepTemplate } from "./template-queries";

/** Whether players may pick this template for a server they sponsor. */
export function TemplateSponsorPanel({
	canEdit,
	template,
}: {
	canEdit: boolean;
	template: ServerTemplate;
}) {
	const id = useId();
	const keep = useKeepTemplate();
	const mark = useMutation({
		mutationFn: (sponsorPick: boolean) =>
			api.put<ServerTemplate>(`${TEMPLATES_API}/${template.id}/sponsors`, {
				sponsorPick,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not change this")),
		onSuccess: (saved) => {
			keep(saved);
			toast.success(
				saved.sponsorPick
					? `Sponsors can pick ${saved.name}`
					: `Sponsors can no longer pick ${saved.name}`
			);
		},
	});
	return (
		<Panel aria-label="Sponsors">
			<PanelTitle
				actions={
					<Switch
						aria-labelledby={id}
						checked={mark.isPending ? mark.variables : template.sponsorPick}
						disabled={!canEdit || mark.isPending}
						onCheckedChange={(on) => mark.mutate(on)}
					/>
				}
				hint="They see its name, note and map pool, never its plugins or settings. A server that has it already keeps it when you switch this off."
				title={
					<span id={id}>Players can pick it for a server they sponsor</span>
				}
			/>
		</Panel>
	);
}
