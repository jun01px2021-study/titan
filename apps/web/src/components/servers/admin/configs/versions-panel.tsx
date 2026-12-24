"use client";

import { Button } from "@hype/ui/components/button";
import type { UseQueryResult } from "@tanstack/react-query";
import { Undo2Icon } from "lucide-react";
import { useState } from "react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";

import { LoadError, SkeletonRows } from "../staff-list-parts";

/** Versions shown before "Show all". */
const FIRST = 5;

/** One saved version of a template or a config. */
interface Version {
	change: string;
	createdAt: string | null;
	revision: number;
}

function VersionRow({
	blocked,
	canEdit,
	current,
	onRestore,
	restoreText,
	version,
}: {
	blocked: boolean;
	canEdit: boolean;
	current: boolean;
	onRestore: () => void;
	restoreText: string;
	version: Version;
}) {
	const name = `version ${version.revision}`;
	return (
		<li className="space-y-1 py-3">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 text-sm">
					<p className="font-medium tabular-nums">Version {version.revision}</p>
					<p className="break-words text-muted-foreground">{version.change}</p>
				</div>
				{current ? <StatusPill tone="good">Current</StatusPill> : null}
				{canEdit && !current ? (
					<ConfirmButton
						confirmLabel="Go back"
						description={`${restoreText} The versions after it stay in this list.`}
						disabled={blocked}
						label={`Go back to ${name}`}
						onConfirm={onRestore}
						title={`Go back to ${name}?`}
					>
						<Undo2Icon />
						Go back
					</ConfirmButton>
				) : null}
			</div>
			<StaffTime
				className="text-muted-foreground text-xs"
				date={version.createdAt}
				empty="No date"
			/>
		</li>
	);
}

/** The saved versions of what is edited, newest first, with a way back. */
export function VersionsPanel({
	blocked,
	busy,
	canEdit,
	current,
	kept,
	onRestore,
	restoreText,
	versions,
}: {
	/** There are unsaved changes: going back would drop them without a word. */
	blocked: boolean;
	/** Going back right now. */
	busy: boolean;
	canEdit: boolean;
	/** The revision in use. */
	current: number;
	/** How many saves the server keeps. */
	kept: number;
	onRestore: (revision: number) => void;
	/** What going back does, for the confirmation. */
	restoreText: string;
	versions: UseQueryResult<{ items: Version[] }>;
}) {
	const [all, setAll] = useState(false);
	if (!versions.data) {
		return versions.error ? (
			<LoadError
				error={versions.error}
				onRetry={() => versions.refetch()}
				title="Could not load the versions"
			/>
		) : (
			<SkeletonRows className="h-20 rounded-xl" count={3} />
		);
	}
	const { items } = versions.data;
	return (
		<Panel aria-label="Versions">
			<PanelTitle
				hint={
					blocked && canEdit
						? "Save or discard your changes before you go back."
						: `The last ${kept} saves are kept.`
				}
				title="Versions"
			/>
			{items.length > 0 ? (
				<ul className="mt-1">
					{items.slice(0, all ? items.length : FIRST).map((version) => (
						<VersionRow
							blocked={blocked || busy}
							canEdit={canEdit}
							current={version.revision === current}
							key={version.revision}
							onRestore={() => onRestore(version.revision)}
							restoreText={restoreText}
							version={version}
						/>
					))}
				</ul>
			) : (
				<p className="mt-3 text-muted-foreground text-sm">
					Not saved yet. Each save is kept here.
				</p>
			)}
			{items.length > FIRST && !all ? (
				<Button onClick={() => setAll(true)} size="sm" variant="outline">
					Show all {items.length}
				</Button>
			) : null}
		</Panel>
	);
}
