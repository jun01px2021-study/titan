"use client";

import {
	isOpenSponsoredMap,
	planSponsoredMap,
	SPONSORED_MAP_MAX_MB,
	SPONSORED_MAP_OPEN_DAYS,
	SPONSORED_MAPS_OPEN_MAX,
	type SponsoredMap,
	type SponsoredMapList,
} from "@hype/contracts/sponsored-map-uploads";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { MapFilesField } from "../admin/map-adds/map-files-field";
import { UploadPanel } from "../admin/map-adds/upload-panel";
import { LoadError, SkeletonRows } from "../admin/staff-list-parts";
import {
	type SponsoredMapUpload,
	sponsoredMapsQuery,
	tellSent,
	useSponsoredMapUpload,
} from "./map-queries";
import { SponsoredMapRow } from "./map-row";

const NO_FILES: readonly File[] = [];
const NOTE = "text-muted-foreground text-sm";
const FILES_HINT = `The .bsp file, up to ${SPONSORED_MAP_MAX_MB.bsp} MB, and its .nav file if it has one. Unpack a .zip or .bz2 first.`;

function UploadForm({ upload }: { upload: SponsoredMapUpload }) {
	const [files, setFiles] = useState(NO_FILES);
	const plan = planSponsoredMap(files);
	const send = () => {
		if (plan.problem !== null) {
			return;
		}
		upload.start(
			plan.map,
			{ files: plan.files.map(({ name, size }) => ({ name, size })) },
			files,
			(sent: SponsoredMap) => {
				setFiles(NO_FILES);
				tellSent(sent);
			}
		);
	};
	return (
		<div className="space-y-3">
			<MapFilesField
				files={files}
				hint={FILES_HINT}
				onChange={setFiles}
				problem={files.length > 0 ? (plan.problem ?? "") : ""}
			/>
			{files.length > 0 ? (
				<Button
					className="h-11 px-5 md:h-9"
					disabled={plan.problem !== null}
					onClick={send}
					type="button"
				>
					Send to staff
				</Button>
			) : null}
		</div>
	);
}

/** The form, or why no map can be uploaded now. */
function NewMap({
	list,
	upload,
}: {
	list: SponsoredMapList;
	upload: SponsoredMapUpload;
}) {
	if (!list.ready) {
		return <p className={NOTE}>Maps cannot be uploaded right now.</p>;
	}
	const open = list.items.filter(({ state }) => isOpenSponsoredMap(state));
	if (open.length >= SPONSORED_MAPS_OPEN_MAX) {
		return (
			<p className={NOTE}>
				{SPONSORED_MAPS_OPEN_MAX} maps are open. Wait until staff have decided
				on one, or delete one, to upload another.
			</p>
		);
	}
	return <UploadForm upload={upload} />;
}

/** Upload a map for the server, and see what staff said about the last ones. */
export function SponsoredMapsPanel({ serverId }: { serverId: string }) {
	const maps = useQuery(sponsoredMapsQuery(serverId));
	const upload = useSponsoredMapUpload(serverId);
	const { data } = maps;
	const busy = upload.state.phase !== "idle";
	return (
		<>
			{busy ? (
				<UploadPanel
					keptDays={SPONSORED_MAP_OPEN_DAYS}
					onCancel={upload.cancel}
					onRetry={upload.retry}
					state={upload.state}
				/>
			) : null}
			<Panel aria-label="Maps" className="space-y-4">
				<PanelTitle
					hint="Upload a map for your server. Staff look at it before it goes on."
					title="Maps"
				/>
				{data ? (
					<>
						{/* Hidden, not gone: the chosen files stay when an upload is cancelled. */}
						<div hidden={busy}>
							<NewMap list={data} upload={upload} />
						</div>
						{data.items.length > 0 ? (
							<ul aria-label="Uploaded maps" className="space-y-2">
								{data.items.map((item) => (
									<SponsoredMapRow
										item={item}
										key={item.id}
										serverId={serverId}
										upload={upload}
									/>
								))}
							</ul>
						) : null}
					</>
				) : null}
				{!data && maps.error ? (
					<LoadError
						error={maps.error}
						onRetry={() => maps.refetch()}
						title="Could not load the maps"
					/>
				) : null}
				{data || maps.error ? null : (
					<SkeletonRows className="h-16 rounded-lg" count={2} />
				)}
			</Panel>
		</>
	);
}
