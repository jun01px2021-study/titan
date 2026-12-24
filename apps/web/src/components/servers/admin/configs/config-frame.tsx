"use client";

import type { ServerConfig } from "@hype/contracts/staff-server-configs";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { StaffPage } from "@/components/admin/kit/surface";
import { PageContainer } from "@/components/site/page-header";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import type { ConfigDraft } from "./config-draft";
import { configQuery } from "./config-queries";
import { ConfigVersionsPanel } from "./config-versions-panel";
import { DraftBar } from "./draft-bar";
import type { ConfigDraftState } from "./use-config-draft";

const FIELD_NAMES: Record<keyof ConfigDraft, string> = {
	description: "note",
	maps: "single maps",
	matches: "maps of this game mode",
	name: "name",
	plugins: "plugins",
	settings: "settings",
};

/** Loads one config, then shows its editor. */
export function ConfigLoader({
	back,
	children,
	configKey,
}: {
	/** The way back while it loads or when it fails. */
	back: ReactNode;
	children: (config: ServerConfig) => ReactNode;
	configKey: string;
}) {
	const config = useQuery(configQuery(configKey));
	if (config.data) {
		return children(config.data);
	}
	return (
		<PageContainer className="space-y-4">
			{back}
			{config.error ? (
				<LoadError
					error={config.error}
					onRetry={() => config.refetch()}
					title="Could not load this page"
				/>
			) : (
				<SkeletonRows className="h-24 rounded-xl" count={5} />
			)}
		</PageContainer>
	);
}

/** The page around an editor: title, tabs, versions and the save bar. */
export function ConfigFrame({
	actions,
	aside,
	canEdit,
	children,
	config,
	edit,
	noun,
	tabs,
	title,
}: {
	actions: ReactNode;
	/** Panels above the versions. */
	aside?: ReactNode;
	canEdit: boolean;
	children: ReactNode;
	config: ServerConfig;
	edit: ConfigDraftState;
	/** What is edited, in words: "game mode". */
	noun: string;
	tabs?: ReactNode;
	title: ReactNode;
}) {
	const version =
		config.revision > 0 ? `Version ${config.revision}.` : "Not saved yet.";
	return (
		<StaffPage
			actions={actions}
			description={`${version} ${
				canEdit
					? "Servers get your changes at their next map change after you save."
					: "Only admins can change this."
			}`}
			title={title}
		>
			{tabs}
			<div
				className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]"
				inert={edit.save.isPending}
			>
				<div className="min-w-0 space-y-5">{children}</div>
				<div className="min-w-0 space-y-5">
					{aside}
					<ConfigVersionsPanel
						blocked={edit.dirty}
						canEdit={canEdit}
						config={config}
						onRestored={edit.load}
					/>
				</div>
			</div>
			<DraftBar
				canEdit={canEdit}
				edit={edit}
				fieldNames={FIELD_NAMES}
				noun={noun}
			/>
		</StaffPage>
	);
}
