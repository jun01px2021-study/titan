"use client";

import { HOST_EDIT_MAX_BYTES } from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, SaveIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { hostApi, useRefreshHost } from "./host-queries";

function editorHint(canSave: boolean, tooBig: boolean): string {
	if (tooBig) {
		return "Too big to save here.";
	}
	return canSave
		? "The server reads most files again on a map change or a restart."
		: "Read only.";
}

/** One text file of the server: read it, and save it when changes are on. */
export function FileEditor({
	canSave,
	id,
	onClose,
	path,
}: {
	canSave: boolean;
	id: string;
	onClose: () => void;
	path: string;
}) {
	const refresh = useRefreshHost(id);
	const file = useQuery({
		gcTime: 0,
		queryFn: () =>
			api.get<{ content: string }>(hostApi(id, "/files/content"), { path }),
		queryKey: ["servers", "admin", "hosts", "file", id, path],
		retry: false,
	});
	const [text, setText] = useState<string | null>(null);
	const loaded = file.data?.content;
	useEffect(() => {
		if (loaded !== undefined) {
			setText(loaded);
		}
	}, [loaded]);
	const changed = text !== null && loaded !== undefined && text !== loaded;
	const tooBig =
		text !== null &&
		new TextEncoder().encode(text).length > HOST_EDIT_MAX_BYTES;
	const save = useMutation({
		mutationFn: () =>
			api.put<{ ok: true }>(hostApi(id, "/files/content"), {
				content: text ?? "",
				path,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "The file was not saved")),
		onSuccess: async () => {
			toast.success(`Saved ${path}`);
			await file.refetch();
			refresh("files");
		},
	});
	let body = <SkeletonRows className="h-80 rounded-lg" count={1} />;
	if (file.error) {
		body = (
			<LoadError
				error={file.error}
				onRetry={() => file.refetch()}
				title="Could not open this file"
			/>
		);
	} else if (text !== null) {
		body = (
			<Textarea
				aria-label={path}
				className="min-h-80 font-mono text-xs leading-relaxed md:min-h-[28rem]"
				onChange={(e) => setText(e.target.value)}
				readOnly={!canSave}
				spellCheck={false}
				value={text}
				wrap="off"
			/>
		);
	}
	return (
		<Panel aria-label="File" className="space-y-3">
			<PanelTitle
				actions={
					<>
						<Button onClick={onClose} size="sm" variant="outline">
							<ArrowLeftIcon data-icon="inline-start" />
							{changed ? "Close without saving" : "Back to folder"}
						</Button>
						{canSave ? (
							<Button
								busy={save.isPending}
								disabled={!changed || tooBig}
								onClick={() => save.mutate()}
								size="sm"
							>
								{save.isPending ? (
									<Spinner />
								) : (
									<SaveIcon data-icon="inline-start" />
								)}
								Save
							</Button>
						) : null}
					</>
				}
				hint={editorHint(canSave, tooBig)}
				title={<span className="break-all font-mono text-sm">{path}</span>}
			/>
			{body}
		</Panel>
	);
}
