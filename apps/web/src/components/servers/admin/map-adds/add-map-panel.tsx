"use client";

import {
	type MapAdd,
	type MapAddPlaces,
	planMapFiles,
} from "@hype/contracts/staff-map-adds";
import { Button } from "@hype/ui/components/button";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	createMapAdd,
	type NewMapAdd,
	tellAdded,
	useKeepMapAdd,
} from "./map-add-queries";
import { MapFilesField } from "./map-files-field";
import { NO_PLACES } from "./places";
import { PlacesField } from "./places-field";
import { UploadPanel } from "./upload-panel";
import type { MapUpload } from "./use-map-upload";
import { useWorkshopPick } from "./use-workshop-pick";
import { WorkshopField } from "./workshop-field";

type Source = "upload" | "workshop";
const NO_FILES: readonly File[] = [];
const TAB = "h-11 px-4 md:h-8";

/** What to do first when nothing is chosen yet; the fields say the rest. */
function missingText(chosen: boolean, source: Source): string {
	if (chosen) {
		return "";
	}
	return source === "upload"
		? "Choose the .bsp file of a map."
		: "Look up a Workshop map first.";
}

/** Add one map: its files or a Workshop item, and where it goes. */
export function AddMapPanel({
	upload,
	uploadsReady,
}: {
	upload: MapUpload;
	uploadsReady: boolean;
}) {
	const keep = useKeepMapAdd();
	const [source, setSource] = useState<Source>(
		uploadsReady ? "upload" : "workshop"
	);
	const [files, setFiles] = useState(NO_FILES);
	const [places, setPlaces] = useState<MapAddPlaces>(NO_PLACES);
	/** "Add this map" was pressed: say what is still missing. */
	const [tried, setTried] = useState(false);
	const workshop = useWorkshopPick();

	const added = (add: MapAdd) => {
		tellAdded(add);
		setFiles(NO_FILES);
		setPlaces(NO_PLACES);
		setTried(false);
		workshop.clear();
	};
	const create = useMutation({
		mutationFn: (body: NewMapAdd) => createMapAdd(body),
		onError: (error) =>
			toast.error(errorMessage(error, "The map could not be added.")),
		onSuccess: async (add) => {
			added(add);
			await keep(add);
		},
	});

	const plan = planMapFiles(files);
	const addUpload = () => {
		if (plan.problem !== null) {
			return;
		}
		upload.start(
			plan.map,
			{
				...places,
				files: plan.files.map(({ name, size }) => ({ name, size })),
				source: "upload",
			},
			files,
			added
		);
	};
	const addWorkshop = () => {
		const { item, map, mapProblem } = workshop;
		if (!item || mapProblem) {
			return;
		}
		create.mutate({ ...places, map, source: "workshop", workshopId: item.id });
	};

	if (upload.state.phase !== "idle") {
		return (
			<UploadPanel
				onCancel={upload.cancel}
				onRetry={upload.retry}
				state={upload.state}
			/>
		);
	}
	const uploading = source === "upload";
	const missing = tried
		? missingText(uploading ? files.length > 0 : workshop.item !== null, source)
		: "";
	return (
		<Panel aria-label="Add a map" className="space-y-5">
			<PanelTitle
				hint="It can be played from the next map change. No server restarts and no game is cut off."
				title="Add a map"
			/>
			<Tabs
				onValueChange={(value) => {
					setSource(value === "workshop" ? "workshop" : "upload");
					setTried(false);
				}}
				value={source}
			>
				<TabsList className="group-data-horizontal/tabs:h-auto">
					<TabsTrigger className={TAB} value="upload">
						Upload files
					</TabsTrigger>
					<TabsTrigger className={TAB} value="workshop">
						Steam Workshop
					</TabsTrigger>
				</TabsList>
				<TabsContent className="pt-2" value="upload">
					{uploadsReady ? (
						<MapFilesField
							files={files}
							onChange={setFiles}
							problem={files.length > 0 ? (plan.problem ?? "") : ""}
						/>
					) : (
						<p className="rounded-xl bg-tint px-4 py-6 text-center text-muted-foreground text-sm">
							Files cannot be uploaded yet: the storage for uploads is not set
							up.
						</p>
					)}
				</TabsContent>
				<TabsContent className="pt-2" value="workshop">
					<WorkshopField pick={workshop} showMissing={tried} />
				</TabsContent>
			</Tabs>
			<div className="space-y-2">
				<h3 className="font-semibold text-sm">Where it goes</h3>
				<PlacesField onChange={setPlaces} places={places} />
			</div>
			<div className="flex flex-wrap items-center gap-3">
				<Button
					busy={create.isPending}
					className="h-11 px-5 md:h-9"
					disabled={uploading && !uploadsReady}
					onClick={() => {
						setTried(true);
						if (uploading) {
							addUpload();
						} else {
							addWorkshop();
						}
					}}
					type="button"
				>
					Add this map
				</Button>
				{missing ? (
					<p className="text-destructive text-sm" role="alert">
						{missing}
					</p>
				) : null}
			</div>
		</Panel>
	);
}
