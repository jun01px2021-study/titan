"use client";

// Bulk actions of the posts manager (#1214), on the shared admin bulk pieces
// of #785: the actions each list offers, and the dialog that confirms one
// (with a reason for remove and restore) and runs it through
// POST /api/social/staff/content/bulk. The server checks each row again and
// answers with what it changed and what it skipped, and why.
import {
	CONTENT_BULK_REASON_ACTIONS,
	type ContentBulkAction,
	type ContentBulkResult,
	type ContentBulkTarget,
} from "@hype/contracts/content-bulk";
import type {
	StaffContentKind,
	StaffContentStateFilter,
} from "@hype/contracts/staff-content";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { PinIcon, PinOffIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import type { BulkAction } from "@/components/admin/bulk/bulk-bar";
import { MIN_REASON_LENGTH } from "@/components/core/reason-dialog";
import { api, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { bulkResultText, KIND_NOUN, KIND_PLURAL } from "./words";

const BULK_API = "/api/social/staff/content/bulk";
const REASON_ACTIONS: ReadonlySet<string> = new Set(
	CONTENT_BULK_REASON_ACTIONS
);

const REMOVE: BulkAction<ContentBulkAction> = {
	destructive: true,
	hint: "Hidden for everyone, with a reason",
	icon: <Trash2Icon />,
	id: "remove",
	label: "Remove",
};
const RESTORE: BulkAction<ContentBulkAction> = {
	hint: "Back on the site, with a reason",
	icon: <RotateCcwIcon />,
	id: "restore",
	label: "Restore",
};
const PINS: readonly BulkAction<ContentBulkAction>[] = [
	{
		hint: "On top of the home feed",
		icon: <PinIcon />,
		id: "pin",
		label: "Pin",
	},
	{
		hint: "Back into the normal order",
		icon: <PinOffIcon />,
		id: "unpin",
		label: "Unpin",
	},
];

/** The actions that fit the kind and state (removed rows can only come back). */
export function contentBulkActions(
	kind: StaffContentKind,
	state: StaffContentStateFilter
): readonly BulkAction<ContentBulkAction>[] {
	if (state === "removed") {
		return [RESTORE];
	}
	return [
		...(kind === "post" ? PINS : []),
		REMOVE,
		...(state === "all" ? [RESTORE] : []),
	];
}

interface Copy {
	confirm: string;
	destructive?: boolean;
	/** "Removed" 3 posts. */
	done: string;
	says: string;
}

const COPY: Record<ContentBulkAction, Copy> = {
	pin: {
		confirm: "Pin",
		done: "Pinned",
		says: "They stay on top of the home feed. Only a few posts can be pinned at once; the rest are skipped.",
	},
	remove: {
		confirm: "Remove",
		destructive: true,
		done: "Removed",
		says: "Removes them for everyone. Those of staff with your role or a higher one, and your own, are skipped.",
	},
	restore: {
		confirm: "Restore",
		done: "Restored",
		says: "Shows them on the site again. Those their authors deleted are skipped.",
	},
	unpin: {
		confirm: "Unpin",
		done: "Unpinned",
		says: "They go back into the normal order of the home feed.",
	},
};

export interface ContentBulkRequest {
	action: ContentBulkAction;
	kind: StaffContentKind;
	target: ContentBulkTarget;
}

/** Confirms one bulk action on `count` posts or comments, then runs it. */
export function ContentBulkDialog({
	request,
	count,
	onClose,
	onDone,
}: {
	request: ContentBulkRequest;
	count: number;
	onClose: () => void;
	/** The action ran: clear the selection and load the list again. */
	onDone: () => void;
}) {
	const { action, kind, target } = request;
	const copy = COPY[action];
	const [reason, setReason] = useState("");
	const asksReason = REASON_ACTIONS.has(action);
	const ready = !asksReason || reason.trim().length >= MIN_REASON_LENGTH;
	const run = useMutation({
		mutationFn: () =>
			api.post<ContentBulkResult>(BULK_API, {
				...target,
				...(asksReason ? { reason: reason.trim() } : {}),
				action,
				kind,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not run the bulk action")),
		onSuccess: (result) => {
			const text = bulkResultText(kind, copy.done, result);
			if (result.changed.length > 0) {
				toast.success(text);
			} else {
				toast.info(text);
			}
			onDone();
			onClose();
		},
	});

	return (
		<Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
			<DialogContent className="sm:max-w-md">
				<form
					className="space-y-4"
					onSubmit={(e) => {
						e.preventDefault();
						if (ready && !run.isPending) {
							run.mutate();
						}
					}}
				>
					<DialogHeader>
						<DialogTitle>
							{copy.confirm} {KIND_PLURAL[kind]}
						</DialogTitle>
						<DialogDescription>
							{copy.says} Each one gets its own entry in the staff log.
						</DialogDescription>
					</DialogHeader>
					{asksReason ? (
						<Field>
							<FieldLabel htmlFor="content-bulk-reason">Reason</FieldLabel>
							<Textarea
								id="content-bulk-reason"
								maxLength={500}
								onChange={(e) => setReason(e.target.value)}
								rows={3}
								value={reason}
							/>
							<FieldDescription>
								Saved in the staff log with each one.
							</FieldDescription>
						</Field>
					) : null}
					<DialogFooter>
						<Button onClick={onClose} type="button" variant="outline">
							Cancel
						</Button>
						<Button
							busy={run.isPending}
							disabled={!ready}
							type="submit"
							variant={copy.destructive ? "destructive" : "default"}
						>
							{copy.confirm} {countLabel(count, KIND_NOUN[kind])}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
