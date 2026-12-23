"use client";

import { useQuery } from "@tanstack/react-query";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { StaffPage } from "@/components/admin/kit/surface";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { BackToUploads, UploadActions } from "./upload-actions";
import { uploadPill, versionText } from "./upload-model";
import { uploadQuery, useChangeUpload } from "./upload-queries";
import { UploadServersPanel } from "./upload-servers-panel";
import { UploadTargetsPanel } from "./upload-targets-panel";
import { UploadVersionsPanel } from "./upload-versions-panel";

/** One uploaded plugin: result per server, where it runs, and its versions. */
export function UploadPage({
	canAdmin,
	id,
}: {
	canAdmin: boolean;
	id: string;
}) {
	const query = useQuery(uploadQuery(id));
	const change = useChangeUpload(id);
	const { data: upload } = query;
	if (!upload) {
		return (
			<StaffPage actions={<BackToUploads />} title="Uploaded plugin">
				{query.error ? (
					<LoadError
						error={query.error}
						onRetry={() => query.refetch()}
						title="Could not load this plugin"
					/>
				) : (
					<SkeletonRows className="h-24 rounded-xl" count={3} />
				)}
			</StaffPage>
		);
	}
	const pill = uploadPill(upload);
	const busy = change.isPending;
	const { revision } = upload;
	const author = upload.author ? ` by ${upload.author}` : "";
	return (
		<StaffPage
			actions={
				<UploadActions
					busy={busy}
					canAdmin={canAdmin}
					onRemove={() => change.mutate({ kind: "remove", revision })}
					onRestore={() => change.mutate({ kind: "restore", revision })}
					upload={upload}
				/>
			}
			badge={
				<StatusPill dot tone={pill.tone}>
					{pill.label}
				</StatusPill>
			}
			description={`Uploaded plugin, ${versionText(upload)}${author}`}
			title={<span className="break-words">{upload.name}</span>}
		>
			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
				<div className="min-w-0 space-y-5">
					<UploadServersPanel
						busy={busy}
						canAdmin={canAdmin}
						onRetry={(serverId) => change.mutate({ kind: "retry", serverId })}
						upload={upload}
					/>
					<UploadVersionsPanel
						busy={busy}
						canAdmin={canAdmin}
						onReturn={(version) =>
							change.mutate({ kind: "return", revision, version })
						}
						upload={upload}
					/>
				</div>
				<UploadTargetsPanel
					busy={busy}
					canAdmin={canAdmin}
					onSave={(targets, onSaved) =>
						change.mutate(
							{ kind: "targets", revision, targets },
							{ onSuccess: onSaved }
						)
					}
					upload={upload}
				/>
			</div>
		</StaffPage>
	);
}
