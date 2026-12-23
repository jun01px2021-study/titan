"use client";

// Bulk actions of the forum manager (#1214), on the shared admin bulk pieces
// of #785: the actions each list offers, and the dialog that confirms one
// (with a reason for remove and restore, a category for move) and runs it
// through POST /api/forum/staff/bulk. The server checks each row again and
// answers with what it changed and what it skipped, and why.
import {
	FORUM_BULK_REASON_ACTIONS,
	type ForumBulkInput,
	type ForumBulkResult,
	type ForumReplyBulkAction,
	type ForumReplyBulkTarget,
	type ForumThreadBulkAction,
	type ForumThreadBulkTarget,
} from "@hype/contracts/forum-bulk";
import type {
	StaffContentStateFilter,
	StaffThreadStateFilter,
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderInputIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import type { BulkAction } from "@/components/admin/bulk/bulk-bar";
import { MIN_REASON_LENGTH } from "@/components/core/reason-dialog";
import { api, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { SimpleSelect } from "../simple-select";
import { FORUM_KEY, FORUM_STAFF_API } from "./forum-shared";
import {
	CATEGORIES_KEY,
	fetchStaffCategories,
} from "./thread-categories-dialog";
import { ACTION_LABEL, ThreadActionIcon } from "./thread-row";

const BULK_API = `${FORUM_STAFF_API}/bulk`;
const REASON_ACTIONS: ReadonlySet<string> = new Set(FORUM_BULK_REASON_ACTIONS);

const REMOVE: BulkAction<"remove"> = {
	destructive: true,
	hint: "Hidden for everyone, with a reason",
	icon: <Trash2Icon />,
	id: "remove",
	label: "Remove",
};
const RESTORE: BulkAction<"restore"> = {
	hint: "Back on the forum, with a reason",
	icon: <RotateCcwIcon />,
	id: "restore",
	label: "Restore",
};

const threadAction = (
	id: Exclude<ForumThreadBulkAction, "move" | "remove" | "restore">,
	hint: string
): BulkAction<ForumThreadBulkAction> => ({
	hint,
	icon: <ThreadActionIcon action={id} />,
	id,
	label: ACTION_LABEL[id],
});

const THREAD_ACTIONS: readonly BulkAction<ForumThreadBulkAction>[] = [
	threadAction("pin", "Keep them at the top of the forum"),
	threadAction("unpin", "Back into the normal order"),
	threadAction("lock", "Nobody can reply"),
	threadAction("unlock", "Replies open again"),
	threadAction("archive", "Read-only, off the main feeds"),
	threadAction("unarchive", "Back in the forum feeds"),
	{
		hint: "Into one category, replacing their others",
		icon: <FolderInputIcon />,
		id: "move",
		label: "Move",
	},
	REMOVE,
];

/** The thread actions that fit the state chip (removed rows can only come back). */
export const threadBulkActions = (
	state: StaffThreadStateFilter
): readonly BulkAction<ForumThreadBulkAction>[] =>
	state === "removed" ? [RESTORE] : THREAD_ACTIONS;

/** The reply actions that fit the state chip. */
export function replyBulkActions(
	state: StaffContentStateFilter
): readonly BulkAction<ForumReplyBulkAction>[] {
	if (state === "visible") {
		return [REMOVE];
	}
	return state === "removed" ? [RESTORE] : [REMOVE, RESTORE];
}

interface Copy {
	confirm: string;
	destructive?: boolean;
	/** "Pinned" 3 threads. */
	done: string;
	says: string;
	title: string;
}

const THREAD_COPY: Record<ForumThreadBulkAction, Copy> = {
	archive: {
		confirm: "Archive",
		done: "Archived",
		says: "They turn read-only and move to the Archived list.",
		title: "Archive threads",
	},
	lock: {
		confirm: "Lock",
		done: "Locked",
		says: "Nobody can reply until they are unlocked.",
		title: "Lock threads",
	},
	move: {
		confirm: "Move",
		done: "Moved",
		says: "Each thread ends up in this one category; its other categories are taken off.",
		title: "Move threads",
	},
	pin: {
		confirm: "Pin",
		done: "Pinned",
		says: "They stay at the top of the forum.",
		title: "Pin threads",
	},
	remove: {
		confirm: "Remove",
		destructive: true,
		done: "Removed",
		says: "Removes the threads and hides their replies for everyone. Threads of staff with your role or a higher one, and your own, are skipped.",
		title: "Remove threads",
	},
	restore: {
		confirm: "Restore",
		done: "Restored",
		says: "Shows the threads and their replies on the forum again. Threads their authors deleted are skipped.",
		title: "Restore threads",
	},
	unarchive: {
		confirm: "Unarchive",
		done: "Unarchived",
		says: "They are back in the forum feeds and open for replies.",
		title: "Unarchive threads",
	},
	unlock: {
		confirm: "Unlock",
		done: "Unlocked",
		says: "Replies are open again.",
		title: "Unlock threads",
	},
	unpin: {
		confirm: "Unpin",
		done: "Unpinned",
		says: "They go back into the normal order.",
		title: "Unpin threads",
	},
};

const REPLY_COPY: Record<ForumReplyBulkAction, Copy> = {
	remove: {
		confirm: "Remove",
		destructive: true,
		done: "Removed",
		says: "Removes the replies for everyone. Replies of staff with your role or a higher one, and your own, are skipped.",
		title: "Remove replies",
	},
	restore: {
		confirm: "Restore",
		done: "Restored",
		says: "Shows the replies in their threads again. Replies their authors deleted are skipped.",
		title: "Restore replies",
	},
};

const nounOf = (kind: ForumBulkInput["kind"], n: number) =>
	kind === "threads"
		? countLabel(n, "thread")
		: countLabel(n, "reply", "replies");

/** "Pinned 3 threads. Skipped 1: 1 already pinned." */
export function bulkResultText(
	kind: ForumBulkInput["kind"],
	done: string,
	result: ForumBulkResult
): string {
	const text = `${done} ${nounOf(kind, result.changed.length)}.`;
	if (result.skipped.length === 0) {
		return text;
	}
	const why = new Map<string, number>();
	for (const s of result.skipped) {
		why.set(s.why, (why.get(s.why) ?? 0) + 1);
	}
	const reasons = [...why].map(([w, n]) => `${n} ${w}`).join(", ");
	return `${text} Skipped ${result.skipped.length}: ${reasons}.`;
}

function CategoryField({
	value,
	onChange,
}: {
	value: string;
	onChange: (id: string) => void;
}) {
	const categories = useQuery({
		queryFn: fetchStaffCategories,
		queryKey: CATEGORIES_KEY,
	});
	const options = [
		{ label: "Pick a category", value: "" },
		...(categories.data?.items ?? []).map((c) => ({
			label: c.name,
			value: c.id,
		})),
	];
	return (
		<Field>
			<FieldLabel htmlFor="forum-bulk-category">Category</FieldLabel>
			<SimpleSelect
				className="w-full"
				id="forum-bulk-category"
				onChange={onChange}
				options={options}
				value={value}
			/>
			{categories.isError ? (
				<FieldDescription>
					{errorMessage(categories.error, "Could not load the categories")}
				</FieldDescription>
			) : null}
		</Field>
	);
}

export type ForumBulkRequest =
	| {
			action: ForumThreadBulkAction;
			kind: "threads";
			target: ForumThreadBulkTarget;
	  }
	| {
			action: ForumReplyBulkAction;
			kind: "replies";
			target: ForumReplyBulkTarget;
	  };

/** Confirms one bulk action on `count` threads or replies, then runs it. */
export function ForumBulkDialog({
	request,
	count,
	onClose,
	onDone,
}: {
	request: ForumBulkRequest;
	count: number;
	onClose: () => void;
	onDone: () => void;
}) {
	const queryClient = useQueryClient();
	const copy =
		request.kind === "threads"
			? THREAD_COPY[request.action]
			: REPLY_COPY[request.action];
	const [reason, setReason] = useState("");
	const [categoryId, setCategoryId] = useState("");
	const asksReason = REASON_ACTIONS.has(request.action);
	const moving = request.kind === "threads" && request.action === "move";
	const ready =
		(!asksReason || reason.trim().length >= MIN_REASON_LENGTH) &&
		(!moving || categoryId !== "");

	const body = (): ForumBulkInput => {
		const extra = {
			...(asksReason ? { reason: reason.trim() } : {}),
			...(moving ? { categoryId } : {}),
		};
		return request.kind === "threads"
			? { ...request.target, ...extra, action: request.action, kind: "threads" }
			: {
					...request.target,
					...extra,
					action: request.action,
					kind: "replies",
				};
	};
	const run = useMutation({
		mutationFn: () => api.post<ForumBulkResult>(BULK_API, body()),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not run the bulk action")),
		onSuccess: (result) => {
			const text = bulkResultText(request.kind, copy.done, result);
			if (result.changed.length > 0) {
				toast.success(text);
			} else {
				toast.info(text);
			}
			queryClient.invalidateQueries({ queryKey: FORUM_KEY });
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
						<DialogTitle>{copy.title}</DialogTitle>
						<DialogDescription>
							{copy.says} Each one gets its own entry in the staff log.
						</DialogDescription>
					</DialogHeader>
					{moving ? (
						<CategoryField onChange={setCategoryId} value={categoryId} />
					) : null}
					{asksReason ? (
						<Field>
							<FieldLabel htmlFor="forum-bulk-reason">Reason</FieldLabel>
							<Textarea
								id="forum-bulk-reason"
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
							{copy.confirm} {nounOf(request.kind, count)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
