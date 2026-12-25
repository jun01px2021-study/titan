"use client";

import type { PluginUploadDetail } from "@hype/contracts/staff-plugin-uploads";
import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon, Trash2Icon, Undo2Icon, UploadIcon } from "lucide-react";
import Link from "next/link";

import { ConfirmButton } from "@/components/core/confirm-button";
import { countLabel } from "@/lib/format";

import { NEW_UPLOAD_HREF, UPLOADS_HREF } from "./upload-queries";

export function BackToUploads() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={UPLOADS_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			Uploaded plugins
		</Button>
	);
}

/** Back for everybody; new version, remove and put back for admins. */
export function UploadActions({
	busy,
	canAdmin,
	onRemove,
	onRestore,
	upload,
}: {
	busy: boolean;
	canAdmin: boolean;
	onRemove: () => void;
	onRestore: () => void;
	upload: PluginUploadDetail;
}) {
	if (!canAdmin) {
		return <BackToUploads />;
	}
	if (upload.removed) {
		return (
			<>
				<BackToUploads />
				<ConfirmButton
					busy={busy}
					confirmLabel="Put back"
					description="The same version goes to the servers, templates and game modes it had, and loads at their next map change."
					onConfirm={onRestore}
					size="default"
					title={`Put ${upload.name} back?`}
					variant="default"
				>
					<Undo2Icon data-icon="inline-start" />
					Put back
				</ConfirmButton>
			</>
		);
	}
	return (
		<>
			<BackToUploads />
			<ConfirmButton
				busy={busy}
				confirmLabel="Remove plugin"
				description={`It comes off ${countLabel(upload.servers.length, "server")} at the next map change, and a file it replaced comes back. The versions are kept, so you can put it back.`}
				destructive
				onConfirm={onRemove}
				size="default"
				title={`Remove ${upload.name}?`}
			>
				<Trash2Icon data-icon="inline-start" />
				Remove
			</ConfirmButton>
			{/* The next version of a sponsor's plugin comes from the sponsor. */}
			{upload.sponsored ? null : (
				<Button nativeButton={false} render={<Link href={NEW_UPLOAD_HREF} />}>
					<UploadIcon data-icon="inline-start" />
					Upload a new version
				</Button>
			)}
		</>
	);
}
