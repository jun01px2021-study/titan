"use client";

import {
	SPONSORED_PLUGINS_OPEN_MAX,
	type SponsoredPluginList,
} from "@hype/contracts/sponsored-plugin-uploads";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	addPicked,
	type PickedFile,
} from "../admin/plugin-uploads/picked-files";
import { UploadFilesField } from "../admin/plugin-uploads/upload-files";
import { LoadError, SkeletonRows } from "../admin/staff-list-parts";
import { checkPicked, placePicked, planPicked } from "./plugin-files";
import {
	sponsoredPluginsQuery,
	useUploadSponsoredPlugin,
} from "./plugin-queries";
import { SponsoredPluginRow } from "./plugin-row";

const NO_FILES: readonly PickedFile[] = [];

function UploadPluginForm({ serverId }: { serverId: string }) {
	const [files, setFiles] = useState(NO_FILES);
	const upload = useUploadSponsoredPlugin(serverId, () => setFiles(NO_FILES));
	const { problem, send } = planPicked(files);
	const add = async (added: PickedFile[]) => {
		try {
			const placed = await placePicked(added);
			setFiles((old) => addPicked(old, placed));
		} catch (error) {
			toast.error(errorMessage(error, "Could not read the files"));
		}
	};
	const move = (from: string, to: string) =>
		setFiles((old) =>
			addPicked(
				[],
				old.map((picked) =>
					picked.path === from ? { ...picked, path: to } : picked
				)
			)
		);
	return (
		<div className="space-y-3">
			<UploadFilesField
				checked={checkPicked(files)}
				choose="Choose the plugin (.smx), its source (.sp) and the files it needs."
				disabled={upload.isPending}
				drop="Drop the plugin (.smx), its source (.sp) and the files it needs here, or choose:"
				files={files}
				note="Staff read the source. Only the other files go to your server."
				onAdd={add}
				onMove={move}
				onRemove={(path) =>
					setFiles((old) => old.filter((picked) => picked.path !== path))
				}
			/>
			{files.length > 0 ? (
				<>
					{problem ? (
						<p className="break-words text-destructive text-sm" role="alert">
							{problem}
						</p>
					) : null}
					<Button
						busy={upload.isPending}
						className="h-11 px-5 md:h-9"
						disabled={problem !== null}
						onClick={() => upload.mutate(send)}
						type="button"
					>
						Send to staff
					</Button>
				</>
			) : null}
		</div>
	);
}

/** The form, or why no plugin can be uploaded now; then the last uploads. */
function Plugins({
	list,
	serverId,
}: {
	list: SponsoredPluginList;
	serverId: string;
}) {
	const waiting = list.items.filter(({ state }) => state === "waiting");
	return (
		<>
			{waiting.length >= SPONSORED_PLUGINS_OPEN_MAX ? (
				<p className="text-muted-foreground text-sm">
					{SPONSORED_PLUGINS_OPEN_MAX} plugins wait for staff. Wait until they
					have decided on one, or withdraw one, to upload another.
				</p>
			) : (
				<UploadPluginForm serverId={serverId} />
			)}
			{list.items.length > 0 ? (
				<ul aria-label="Uploaded plugins" className="space-y-2">
					{list.items.map((item) => (
						<SponsoredPluginRow item={item} key={item.id} serverId={serverId} />
					))}
				</ul>
			) : null}
		</>
	);
}

/** Upload a plugin for the server, and see what staff said about the last ones. */
export function SponsoredPluginsPanel({ serverId }: { serverId: string }) {
	const plugins = useQuery(sponsoredPluginsQuery(serverId));
	const { data, error } = plugins;
	return (
		<Panel aria-label="Plugins" className="space-y-4">
			<PanelTitle
				hint="Upload a SourceMod plugin with its source. Staff read it before it goes on your server."
				title="Plugins"
			/>
			{data ? <Plugins list={data} serverId={serverId} /> : null}
			{!data && error ? (
				<LoadError
					error={error}
					onRetry={() => plugins.refetch()}
					title="Could not load the plugins"
				/>
			) : null}
			{data || error ? null : (
				<SkeletonRows className="h-16 rounded-lg" count={2} />
			)}
		</Panel>
	);
}
