"use client";

import type { ServerFileList } from "@hype/contracts/staff-server-files";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { FileTextIcon, PuzzleIcon } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import {
	ListTools,
	NoListMatch,
	useListTools,
} from "@/components/admin/kit/list-tools";
import {
	EmptyState,
	Panel,
	PanelTitle,
	StaffPage,
} from "@/components/admin/kit/surface";
import { RelativeTime } from "@/components/site/relative-time";
import { countLabel } from "@/lib/format";

import { UPLOADS_HREF } from "../plugin-uploads/upload-queries";
import { pluginsHref, serverFilesQuery } from "../plugins/plugin-queries";
import { placeLine } from "../server-place";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { BackToServers } from "./back-to-servers";
import { FILE_SORTS, fileFilters, fileText } from "./files-model";
import { FilesTable } from "./files-table";
import { ServerTabs } from "./server-tabs";
import { ServerTitle } from "./server-title";

function FileList({ data }: { data: ServerFileList }) {
	const { files, more, reportedAt } = data;
	const filters = useMemo(() => fileFilters(files), [files]);
	const { shown, tools } = useListTools({
		filters,
		rows: files,
		sorts: FILE_SORTS,
		textOf: fileText,
	});
	return (
		<>
			<Panel aria-label="Report" className="space-y-2">
				<PanelTitle
					hint="Names, sizes and times only. Files with keys or passwords are never listed."
					title={countLabel(files.length, "file")}
				/>
				<p className="text-muted-foreground text-sm">
					{reportedAt ? (
						<>
							Reported <RelativeTime date={reportedAt} />, once per map.{" "}
						</>
					) : null}
					{more > 0 ? `${countLabel(more, "more file")} did not fit. ` : null}
					To change a gamedata, phrases or config file, put it in a{" "}
					<Link
						className="text-foreground underline underline-offset-4"
						href={UPLOADS_HREF}
					>
						plugin upload
					</Link>
					: it loads at the next map change.
				</p>
			</Panel>
			<ListTools
				label="Search files"
				placeholder="Name, folder or upload"
				tools={tools}
			/>
			{shown.length > 0 ? (
				<Panel aria-label="Files" flush>
					<FilesTable files={shown} />
				</Panel>
			) : (
				<NoListMatch noun="files" tools={tools} />
			)}
		</>
	);
}

/** One game server's gamedata, phrases, configs and other files. */
export function FilesPage({ id }: { id: string }) {
	const query = useQuery(serverFilesQuery(id));
	const { data } = query;
	if (!data) {
		return (
			<StaffPage actions={<BackToServers />} title="Files">
				<ServerTabs id={id} />
				{query.error ? (
					<LoadError
						error={query.error}
						onRetry={() => query.refetch()}
						title="Could not load this server's files"
					/>
				) : (
					<SkeletonRows className="h-24 rounded-xl" count={3} />
				)}
			</StaffPage>
		);
	}
	return (
		<StaffPage
			actions={
				<>
					<BackToServers />
					<Button
						nativeButton={false}
						render={<Link href={pluginsHref(id)} />}
						variant="outline"
					>
						<PuzzleIcon data-icon="inline-start" />
						Plugin report
					</Button>
				</>
			}
			description={placeLine(data.server)}
			title={<ServerTitle place={data.server} />}
		>
			<ServerTabs id={id} />
			{data.files.length > 0 ? (
				<FileList data={data} />
			) : (
				<EmptyState
					hint="A server sends the list of its files about a minute after a map starts. Change its map, or check that it is running, then look again."
					icon={FileTextIcon}
					title="This server has not reported its files yet"
				/>
			)}
		</StaffPage>
	);
}
