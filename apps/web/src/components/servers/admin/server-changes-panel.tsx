"use client";

// The last changes of which servers have a map pool or a template, with an
// undo (titantf/titan#690): the undo of the staff log, on the page of the thing.
import type {
	ServerChange,
	ServerChangeList,
} from "@hype/contracts/staff-server-changes";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Undo2Icon } from "lucide-react";
import { useState } from "react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { SERVER_CHANGES_KEY } from "./map-pools/pool-queries";
import { changeText, undoText } from "./server-changes-text";
import { LoadError } from "./staff-list-parts";

/** Changes shown before "Show all". */
const FIRST = 3;

const NOUN = { "map-pools": "map pool", templates: "template" } as const;
type Of = keyof typeof NOUN;

/** Everything that shows which servers have a pool or a template. */
const CHANGED_KEYS = [
	SERVER_CHANGES_KEY,
	["servers", "admin", "map-pools"],
	["servers", "admin", "templates"],
	["servers", "admin", "plugins"],
];

const STATE_NOTE = {
	changed: "No undo: changed again since, or done by staff with a higher role",
	ready: "",
	undone: "Undone",
} as const satisfies Record<ServerChange["state"], string>;

function ChangeRow({
	busy,
	canEdit,
	change,
	noun,
	onUndo,
}: {
	busy: boolean;
	canEdit: boolean;
	change: ServerChange;
	noun: (typeof NOUN)[Of];
	onUndo: () => void;
}) {
	const { by, createdAt, state, undoneBy } = change;
	const note = undoneBy ? `Undone by ${undoneBy}` : STATE_NOTE[state];
	return (
		<li className="space-y-1 py-3">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 text-sm">
					<p className="break-words">{changeText(change)}</p>
					{note ? (
						<p className="break-words text-muted-foreground">{note}</p>
					) : null}
				</div>
				{canEdit && state === "ready" ? (
					<ConfirmButton
						confirmLabel="Undo"
						description={undoText(change, noun)}
						disabled={busy}
						label={`Undo: ${changeText(change)}`}
						onConfirm={onUndo}
						title="Undo this change?"
					>
						<Undo2Icon />
						Undo
					</ConfirmButton>
				) : null}
			</div>
			<p className="text-muted-foreground text-xs">
				{by || "Staff"}, <StaffTime date={createdAt} empty="no date" />
			</p>
		</li>
	);
}

/** Shows nothing until the servers were changed once. */
export function ServerChangesPanel({
	canEdit,
	id,
	of,
}: {
	canEdit: boolean;
	id: string;
	of: Of;
}) {
	const noun = NOUN[of];
	const queryClient = useQueryClient();
	const [all, setAll] = useState(false);
	const changes = useQuery({
		queryFn: () =>
			api.get<ServerChangeList>(
				`/api/servers/admin/${of}/${id}/server-changes`
			),
		queryKey: [...SERVER_CHANGES_KEY, of, id],
	});
	const undo = useMutation({
		mutationFn: (change: ServerChange) =>
			api.post(`/api/admin/logs/${change.id}/undo`, {
				reason: `on the page of the ${noun}`,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not undo the change")),
		// Also after a refusal: then the list here is out of date.
		onSettled: () =>
			Promise.all(
				CHANGED_KEYS.map((queryKey) =>
					queryClient.invalidateQueries({ queryKey })
				)
			),
		onSuccess: () => toast.success("Change undone"),
	});
	if (!changes.data) {
		return changes.error ? (
			<LoadError
				error={changes.error}
				onRetry={() => changes.refetch()}
				title="Could not load the last changes of the servers"
			/>
		) : null;
	}
	const { items } = changes.data;
	if (items.length === 0) {
		return null;
	}
	return (
		<Panel aria-label="Last changes of the servers">
			<PanelTitle
				hint="The last change has an undo, until a server is changed again."
				title="Last changes of the servers"
			/>
			<ul className="mt-1">
				{items.slice(0, all ? items.length : FIRST).map((change) => (
					<ChangeRow
						busy={undo.isPending}
						canEdit={canEdit}
						change={change}
						key={change.id}
						noun={noun}
						onUndo={() => undo.mutate(change)}
					/>
				))}
			</ul>
			{items.length > FIRST && !all ? (
				<Button onClick={() => setAll(true)} size="sm" variant="outline">
					Show all {items.length}
				</Button>
			) : null}
		</Panel>
	);
}
