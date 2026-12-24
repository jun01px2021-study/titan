"use client";

import { useQuery } from "@tanstack/react-query";

import { PageContainer } from "@/components/site/page-header";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { BackToTemplates } from "./back-to-templates";
import { TemplateEditor } from "./template-editor";
import { templateListQuery, templateQuery } from "./template-queries";
import type { TemplateTab } from "./template-tabs";

/** One server template: loads it with the pools, game modes and servers. */
export function TemplatePage({
	id,
	canEdit,
	tab,
}: {
	id: string;
	canEdit: boolean;
	tab: TemplateTab;
}) {
	const template = useQuery(templateQuery(id));
	const list = useQuery(templateListQuery);
	const failed = [template, list].find((q) => q.error && !q.data);
	if (template.data && list.data) {
		return (
			<TemplateEditor
				canEdit={canEdit}
				list={list.data}
				tab={tab}
				template={template.data}
			/>
		);
	}
	return (
		<PageContainer className="space-y-4">
			<BackToTemplates />
			{failed ? (
				<LoadError
					error={failed.error}
					onRetry={() => failed.refetch()}
					title="Could not load this template"
				/>
			) : (
				<SkeletonRows className="h-24 rounded-xl" count={5} />
			)}
		</PageContainer>
	);
}
