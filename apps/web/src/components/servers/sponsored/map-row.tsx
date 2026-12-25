"use client";

import {
	isOpenSponsoredMap,
	type SponsoredMap,
} from "@hype/contracts/sponsored-map-uploads";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { ConfirmButton } from "@/components/core/confirm-button";
import { RelativeTime } from "@/components/site/relative-time";
import { formatBytes } from "@/lib/format";

import { ResumeButton } from "../admin/map-adds/resume-button";
import {
	type SponsoredMapUpload,
	tellSent,
	useDeleteSponsoredMap,
} from "./map-queries";
import { sponsoredMapState } from "./map-state";

/** One uploaded map: its state, and going on or deleting while it is open. */
export function SponsoredMapRow({
	item,
	serverId,
	upload,
}: {
	item: SponsoredMap;
	serverId: string;
	upload: SponsoredMapUpload;
}) {
	const remove = useDeleteSponsoredMap(serverId, upload.forget);
	const sending = upload.state.id === item.id;
	const { label, text, tone } = sponsoredMapState(item, sending);
	const there = item.upload?.mine ? item.upload : null;
	const canDelete = isOpenSponsoredMap(item.state) && !sending;
	return (
		<li className="space-y-2 rounded-lg bg-tint px-3 py-3">
			<div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
				<div className="min-w-0 flex-1 basis-48">
					<p className="break-all font-medium text-sm">{item.map}</p>
					<p className="break-words text-muted-foreground text-xs tabular-nums">
						{item.uploadedBy} <RelativeTime date={item.createdAt} />,{" "}
						{item.files
							.map(({ name, size }) => `${name} (${formatBytes(size)})`)
							.join(", ")}
					</p>
				</div>
				<StatusPill tone={tone}>{label}</StatusPill>
			</div>
			{text ? <p className="break-words text-sm">{text}</p> : null}
			{canDelete ? (
				<div className="flex flex-wrap gap-2">
					{there ? (
						<ResumeButton
							disabled={upload.state.phase !== "idle"}
							files={item.files}
							map={item.map}
							onResume={(files) => upload.resume(item, there, files, tellSent)}
							there={there}
						/>
					) : null}
					<ConfirmButton
						busy={remove.isPending}
						className="h-11 px-4 md:h-9"
						confirmLabel="Delete"
						description="Its files are deleted and staff no longer see it."
						destructive
						label={`Delete ${item.map}`}
						onConfirm={() => remove.mutate(item)}
						title={`Delete ${item.map}?`}
					>
						Delete
					</ConfirmButton>
				</div>
			) : null}
		</li>
	);
}
