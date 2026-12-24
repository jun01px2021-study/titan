"use client";

import {
	packKey,
	type ServerConfig,
} from "@hype/contracts/staff-server-configs";
import type { ServerTemplateSummary } from "@hype/contracts/staff-server-templates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { TEMPLATES_HREF, templateHref } from "../server-links";
import { BackToTemplates } from "../templates/back-to-templates";
import { templateListQuery } from "../templates/template-queries";
import { ConfigDetailsPanel } from "./config-details-panel";
import { editPart } from "./config-draft";
import { ConfigFrame, ConfigLoader } from "./config-frame";
import { CONFIGS_API, configListQuery, configQuery } from "./config-queries";
import { PackMapsPanel } from "./pack-maps-panel";
import { PartPanel } from "./part-panel";
import { useConfigDraft } from "./use-config-draft";

function DeleteMode({ inUse, mode }: { inUse: boolean; mode: ServerConfig }) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const remove = useMutation({
		mutationFn: () => api.delete<{ ok: true }>(`${CONFIGS_API}/${mode.key}`),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not delete the game mode")),
		onSuccess: () => {
			toast.success(`Deleted ${mode.name}`);
			queryClient.invalidateQueries({ queryKey: configListQuery.queryKey });
			queryClient.invalidateQueries({ queryKey: templateListQuery.queryKey });
			queryClient.removeQueries({ queryKey: configQuery(mode.key).queryKey });
			router.replace(TEMPLATES_HREF);
		},
	});
	return (
		<ConfirmButton
			busy={remove.isPending}
			confirmLabel="Delete game mode"
			description="Its plugins, settings and older versions are gone for good."
			destructive
			disabled={inUse}
			onConfirm={() => remove.mutate()}
			size="default"
			title={`Delete ${mode.name}?`}
		>
			<Trash2Icon />
			Delete
		</ConfirmButton>
	);
}

function UsedBy({
	templates,
}: {
	/** Undefined while they load. */
	templates: ServerTemplateSummary[] | undefined;
}) {
	return (
		<Panel aria-label="Templates that use it">
			<PanelTitle
				hint="Pick game modes on the Game modes tab of a template. A game mode can be deleted once no template uses it."
				title="Templates that use it"
			/>
			{templates?.length === 0 ? (
				<p className="mt-3 text-sm text-warning">
					None: no server plays this game mode yet.
				</p>
			) : null}
			<ul className="mt-3 space-y-1.5 text-sm">
				{templates?.map((template) => (
					<li key={template.id}>
						<Link
							className="underline-offset-4 hover:underline focus-visible:underline"
							href={templateHref(template.id)}
						>
							{template.name}
						</Link>
					</li>
				))}
			</ul>
		</Panel>
	);
}

function GameModeEditor({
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
	const templates = data?.items.filter((t) => t.packIds.includes(id));
	return (
		<ConfigFrame
			actions={
				<>
					<BackToTemplates />
					{canEdit ? (
						<DeleteMode inUse={templates?.length !== 0} mode={config} />
					) : null}
				</>
			}
			aside={
				<>
					<ConfigDetailsPanel canEdit={canEdit} edit={edit} isPack />
					<UsedBy templates={templates} />
				</>
			}
			canEdit={canEdit}
			config={config}
			edit={edit}
			noun="game mode"
			title={config.name}
		>
			<PartPanel
				canEdit={canEdit}
				hint="On the maps of this game mode only. Wins over All servers and the template."
				onChange={(part) => edit.edit((d) => editPart(d, null, () => part))}
				part={edit.draft}
				show="both"
				target="this game mode"
			/>
			<PackMapsPanel canEdit={canEdit} draft={edit.draft} onEdit={edit.edit} />
		</ConfigFrame>
	);
}

/** One game mode: its maps, its plugins and settings, and who uses it. */
export function GameModePage({
	canEdit,
	id,
}: {
	canEdit: boolean;
	id: string;
}) {
	return (
		<ConfigLoader back={<BackToTemplates />} configKey={packKey(id)}>
			{(config) => <GameModeEditor canEdit={canEdit} config={config} id={id} />}
		</ConfigLoader>
	);
}
