"use client";

import {
	flaggedMaps,
	type MapPool,
	type MapPoolCatalog,
	type MapPoolList,
	POOL_DESCRIPTION_MAX,
	POOL_NAME_MAX,
	playedMaps,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Spinner } from "@hype/ui/components/spinner";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcwIcon, SaveIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Panel, PanelTitle, StaffPage } from "@/components/admin/kit/surface";
import { ConfirmButton, ConfirmDialog } from "@/components/core/confirm-button";
import { api, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { LeaveGuard } from "../leave-guard";
import { ServerChangesPanel } from "../server-changes-panel";
import { BackToPools } from "./back-to-pools";
import { MultimodPanel } from "./multimod-panel";
import type { PoolDraft } from "./pool-draft";
import { DraftKindField } from "./pool-kind-field";
import { FlaggedMapList } from "./pool-map-flags";
import { PoolMapsPanel } from "./pool-maps-panel";
import {
	POOLS_API,
	POOLS_HREF,
	poolListQuery,
	poolQuery,
} from "./pool-queries";
import { playedPoolId } from "./pool-server-state";
import { PoolServersPanel } from "./pool-servers-panel";
import { PoolVersionsPanel } from "./pool-versions-panel";
import { type PoolDraftState, usePoolDraft } from "./use-pool-draft";

const FIELD_NAMES: Record<keyof PoolDraft, string> = {
	categories: "categories",
	description: "note",
	maps: "maps",
	name: "name",
	type: "kind",
};

function DeletePool({ pool, inUse }: { pool: MapPool; inUse: boolean }) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const remove = useMutation({
		mutationFn: () => api.delete<{ ok: true }>(`${POOLS_API}/${pool.id}`),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not delete the pool")),
		onSuccess: () => {
			toast.success(`Deleted ${pool.name}`);
			queryClient.invalidateQueries({ queryKey: poolListQuery.queryKey });
			queryClient.removeQueries({ queryKey: poolQuery(pool.id).queryKey });
			router.replace(POOLS_HREF);
		},
	});
	return (
		<ConfirmButton
			busy={remove.isPending}
			confirmLabel="Delete pool"
			description="Its list of maps and its older versions are gone for good."
			destructive
			disabled={inUse}
			onConfirm={() => remove.mutate()}
			size="default"
			title={`Delete ${pool.name}?`}
		>
			<Trash2Icon />
			Delete
		</ConfirmButton>
	);
}

function DetailsPanel({
	edit,
	canEdit,
}: {
	edit: PoolDraftState;
	canEdit: boolean;
}) {
	return (
		<Panel aria-label="Details" className="space-y-4">
			<PanelTitle title="Details" />
			<Field>
				<FieldLabel htmlFor="pool-name">Name</FieldLabel>
				<Input
					autoComplete="off"
					id="pool-name"
					maxLength={POOL_NAME_MAX}
					onChange={(e) => edit.setDraft({ name: e.target.value })}
					readOnly={!canEdit}
					value={edit.draft.name}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor="pool-description">Note for staff</FieldLabel>
				<Textarea
					id="pool-description"
					maxLength={POOL_DESCRIPTION_MAX}
					onChange={(e) => edit.setDraft({ description: e.target.value })}
					placeholder={canEdit ? "What this pool is for" : ""}
					readOnly={!canEdit}
					rows={2}
					value={edit.draft.description}
				/>
			</Field>
			<DraftKindField canEdit={canEdit} edit={edit} />
		</Panel>
	);
}

/**
 * Above the tab bar on a phone: what is not saved yet, Discard and Save. Maps
 * the draft adds that lack a mission or a nav file are named before the save.
 */
function SaveBar({
	catalog,
	edit,
	pool,
}: {
	catalog: MapPoolCatalog;
	edit: PoolDraftState;
	pool: MapPool;
}) {
	const [asking, setAsking] = useState(false);
	const flagged = flaggedMaps(
		catalog,
		playedMaps(edit.draft),
		playedMaps(pool)
	);
	const busy = edit.save.isPending;
	const names = edit.changed.map((field) => FIELD_NAMES[field]).join(", ");
	const problem = edit.outdated
		? "Somebody else saved this pool. Discard your changes to load the new version, then make them again."
		: edit.problem;
	return (
		<div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 pb-3 md:bottom-0">
			<div className="flex flex-col gap-3 rounded-xl bg-popover/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
				<p
					aria-live="polite"
					className={
						problem
							? "min-w-0 text-sm text-warning"
							: "min-w-0 text-muted-foreground text-sm"
					}
					role="status"
				>
					{problem ?? `Not saved yet: ${names}.`}
				</p>
				<div className="flex shrink-0 gap-2">
					<Button busy={busy} onClick={edit.discard} variant="outline">
						<RotateCcwIcon />
						Discard
					</Button>
					<Button
						busy={busy}
						className="flex-1 sm:flex-none"
						disabled={problem !== null}
						onClick={() =>
							flagged.length > 0 ? setAsking(true) : edit.save.mutate()
						}
					>
						{busy ? <Spinner /> : <SaveIcon />}
						Save changes
					</Button>
				</div>
			</div>
			<ConfirmDialog
				body={<FlaggedMapList flagged={flagged} />}
				confirmLabel="Save anyway"
				description="Servers that play this pool get these maps too. Go back to change the list, or save it as it is."
				onConfirm={() => edit.save.mutate()}
				onOpenChange={setAsking}
				open={asking}
				title={`${countLabel(flagged.length, "new map")} may not work`}
			/>
		</div>
	);
}

/** The editor of one pool: its maps and missions, servers and versions. */
export function PoolEditor({
	pool,
	catalog,
	list,
	canEdit,
}: {
	pool: MapPool;
	catalog: MapPoolCatalog;
	list: MapPoolList;
	canEdit: boolean;
}) {
	const edit = usePoolDraft(pool, catalog.missions);
	const inUse = list.servers.some((server) =>
		[server.poolId, playedPoolId(server)].includes(pool.id)
	);
	const deleteHint =
		canEdit && inUse
			? " To delete it, take it off its servers and templates first."
			: "";
	return (
		<StaffPage
			actions={
				<>
					<BackToPools />
					{canEdit ? <DeletePool inUse={inUse} pool={pool} /> : null}
				</>
			}
			description={`${countLabel(pool.mapCount, "map")}, version ${pool.revision}. ${
				canEdit
					? "Servers get your changes after you save."
					: "Only admins can change a pool."
			}${deleteHint}`}
			title={pool.name}
		>
			<div
				className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]"
				inert={edit.save.isPending}
			>
				{edit.draft.type === "multimod" ? (
					<MultimodPanel canEdit={canEdit} catalog={catalog} edit={edit} />
				) : (
					<PoolMapsPanel canEdit={canEdit} catalog={catalog} edit={edit} />
				)}
				<div className="min-w-0 space-y-5">
					<PoolServersPanel
						canEdit={canEdit}
						catalog={catalog}
						list={list}
						pool={pool}
					/>
					<ServerChangesPanel canEdit={canEdit} id={pool.id} of="map-pools" />
					<DetailsPanel canEdit={canEdit} edit={edit} />
					<PoolVersionsPanel
						blocked={edit.dirty}
						canEdit={canEdit}
						onRestored={edit.load}
						pool={pool}
					/>
				</div>
			</div>
			{canEdit && edit.dirty ? (
				<SaveBar catalog={catalog} edit={edit} pool={pool} />
			) : null}
			<LeaveGuard
				description="Your changes to this pool are not saved and are lost."
				dirty={edit.dirty}
			/>
		</StaffPage>
	);
}
