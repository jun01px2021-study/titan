"use client";

import { RotateCwIcon } from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";

import { useReload } from "./reload-queries";
import { ReloadResults } from "./reload-results";

/** Reload one plugin on one server, with the server's answer under it. */
export function ReloadPlugin({
	file,
	server,
}: {
	/** Path below `plugins/`: `dodgeball/rocket.smx`. */
	file: string;
	server: { id: string; name: string };
}) {
	const reload = useReload();
	return (
		<div className="space-y-3">
			<ConfirmButton
				busy={reload.isPending}
				confirmLabel="Reload"
				description={`It stops and starts again on ${server.name} right away, also while people play.`}
				onConfirm={() =>
					reload.mutate({
						cfg: "",
						phrases: true,
						plugin: file,
						serverIds: [server.id],
					})
				}
				title={`Reload ${file}?`}
			>
				<RotateCwIcon data-icon="inline-start" />
				Reload with its phrases
			</ConfirmButton>
			{reload.data ? (
				<ReloadResults sent={reload.data} sentAt={reload.submittedAt} />
			) : null}
		</div>
	);
}
