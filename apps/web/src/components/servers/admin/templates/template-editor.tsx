"use client";

import type {
	ServerTemplate,
	ServerTemplateList,
} from "@hype/contracts/staff-server-templates";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { StaffPage } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { SubNav } from "@/components/site/sub-nav";
import { api, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { DraftBar } from "../configs/draft-bar";
import { PartPanel } from "../configs/part-panel";
import { ServerChangesPanel } from "../server-changes-panel";
import { TEMPLATES_HREF } from "../server-links";
import { BackToTemplates } from "./back-to-templates";
import { TemplateDetailsPanel } from "./template-details-panel";
import type { TemplateDraft } from "./template-draft";
import { TemplateFillButton } from "./template-fill";
import { TemplateMissionPanel } from "./template-mission-panel";
import { TemplateModesPanel } from "./template-modes-panel";
import {
	TEMPLATES_API,
	templateListQuery,
	templateQuery,
} from "./template-queries";
import { TemplateServersPanel } from "./template-servers-panel";
import { TemplateSponsorPanel } from "./template-sponsor-panel";
import { type TemplateTab, templateTabs } from "./template-tabs";
import { TemplateVersionsPanel } from "./template-versions-panel";
import {
	type TemplateDraftState,
	useTemplateDraft,
} from "./use-template-draft";

const FIELD_NAMES: Record<keyof TemplateDraft, string> = {
	description: "note",
	name: "name",
	packIds: "game modes",
	plugins: "plugins",
	poolId: "map pool",
	settings: "settings",
};

function DeleteTemplate({
	template,
	inUse,
}: {
	template: ServerTemplate;
	inUse: boolean;
}) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const remove = useMutation({
		mutationFn: () =>
			api.delete<{ ok: true }>(`${TEMPLATES_API}/${template.id}`),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not delete the template")),
		onSuccess: () => {
			toast.success(`Deleted ${template.name}`);
			queryClient.invalidateQueries({ queryKey: templateListQuery.queryKey });
			queryClient.removeQueries({
				queryKey: templateQuery(template.id).queryKey,
			});
			router.replace(TEMPLATES_HREF);
		},
	});
	return (
		<ConfirmButton
			busy={remove.isPending}
			confirmLabel="Delete template"
			description="Its content and its older versions are gone for good."
			destructive
			disabled={inUse}
			onConfirm={() => remove.mutate()}
			size="default"
			title={`Delete ${template.name}?`}
		>
			<Trash2Icon />
			Delete
		</ConfirmButton>
	);
}

interface TabProps {
	canEdit: boolean;
	edit: TemplateDraftState;
	list: ServerTemplateList;
	template: ServerTemplate;
}

const TABS: Record<TemplateTab, (props: TabProps) => ReactNode> = {
	"game-modes": (props) => <TemplateModesPanel {...props} />,
	"map-pool": (props) => <TemplateDetailsPanel {...props} />,
	"mission-pool": ({ canEdit, template }) => (
		<TemplateMissionPanel canEdit={canEdit} template={template} />
	),
	plugins: ({ canEdit, edit, list }) => (
		<PartPanel
			actions={<TemplateFillButton edit={edit} list={list} />}
			canEdit={canEdit}
			hint="A plugin off here is off on every server of the template, from its next map change. A game mode, a server's exceptions or a single map can switch it again."
			onChange={({ plugins }) => edit.setDraft({ plugins })}
			part={edit.draft}
			show="plugins"
			target="this template"
		/>
	),
	servers: ({ canEdit, list, template }) => (
		<>
			<TemplateServersPanel canEdit={canEdit} list={list} template={template} />
			<ServerChangesPanel canEdit={canEdit} id={template.id} of="templates" />
			<TemplateSponsorPanel canEdit={canEdit} template={template} />
		</>
	),
	settings: ({ canEdit, edit }) => (
		<PartPanel
			canEdit={canEdit}
			hint="These replace the settings of All servers. A game mode, a server's exceptions or a single map can replace them again."
			onChange={({ settings }) => edit.setDraft({ settings })}
			part={edit.draft}
			show="settings"
			target="this template"
		/>
	),
};

/** One tab of a template, with its versions next to it. */
export function TemplateEditor({
	template,
	list,
	canEdit,
	tab,
}: {
	template: ServerTemplate;
	list: ServerTemplateList;
	canEdit: boolean;
	tab: TemplateTab;
}) {
	const edit = useTemplateDraft(template);
	const servers = list.servers.filter((s) => s.templateId === template.id);
	const inUse = servers.length > 0;
	const deleteHint =
		canEdit && inUse ? " To delete it, take it off its servers first." : "";
	return (
		<StaffPage
			actions={
				<>
					<BackToTemplates />
					{canEdit ? (
						<DeleteTemplate inUse={inUse} template={template} />
					) : null}
				</>
			}
			description={`Version ${template.revision}, on ${countLabel(servers.length, "server")}. ${
				canEdit
					? "Servers get your changes at their next map change after you save."
					: "Only admins can change a template."
			}${deleteHint}`}
			title={template.name}
		>
			<SubNav items={templateTabs(template.id)} label="Template" />
			<div
				className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]"
				inert={edit.save.isPending}
			>
				<div className="min-w-0 space-y-5">
					{TABS[tab]({ canEdit, edit, list, template })}
				</div>
				<TemplateVersionsPanel
					blocked={edit.dirty}
					canEdit={canEdit}
					onRestored={edit.load}
					template={template}
				/>
			</div>
			<DraftBar
				canEdit={canEdit}
				edit={edit}
				fieldNames={FIELD_NAMES}
				noun="template"
			/>
		</StaffPage>
	);
}
