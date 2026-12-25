"use client";

import type {
	StaffReplyRow,
	StaffThreadPatch,
	StaffThreadRow,
} from "@hype/contracts/staff-content";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { fail } from "../content/parts";
import { FORUM_KEY, FORUM_STAFF_API } from "./forum-shared";

type Flag = "archived" | "pinned" | "locked";

/** The menu or the dialog is gone by now: say that it runs (#1533). */
const SAVING = "forum-staff-saving";
const running = {
	onMutate: () => {
		toast.loading("Saving", { id: SAVING });
	},
	onSettled: () => {
		toast.dismiss(SAVING);
	},
};

const FLAG_DONE: Record<Flag, { off: string; on: string }> = {
	archived: {
		off: "Unarchived. It is back in the forum feeds.",
		on: "Archived. It is read-only and listed under Archive.",
	},
	locked: {
		off: "Unlocked. Replies are open again.",
		on: "Locked. Nobody can reply.",
	},
	pinned: {
		off: "Unpinned.",
		on: "Pinned. It stays at the top of the forum.",
	},
};

/**
 * Staff actions on threads and replies. Pin and lock apply at once, with an
 * Undo in the toast; remove and restore take the reason the caller asked for.
 * `onChanged` gets the fresh row (to update an open detail panel).
 */
export function useForumActions(onChanged?: (row: StaffThreadRow) => void) {
	const queryClient = useQueryClient();
	const refresh = () => queryClient.invalidateQueries({ queryKey: FORUM_KEY });
	const changed = (row: StaffThreadRow) => {
		onChanged?.(row);
		refresh();
	};

	const patch = useMutation({
		mutationFn: (input: { body: StaffThreadPatch; id: string }) =>
			api.patch<StaffThreadRow>(
				`${FORUM_STAFF_API}/threads/${input.id}`,
				input.body
			),
		onError: fail("Could not update the thread"),
		onMutate: running.onMutate,
		onSettled: running.onSettled,
	});

	const setFlag = (id: string, flag: Flag, value: boolean, undo = true) =>
		patch.mutate(
			{ body: { [flag]: value } satisfies StaffThreadPatch, id },
			{
				onSuccess: (row) => {
					changed(row);
					toast.success(
						FLAG_DONE[flag][value ? "on" : "off"],
						undo
							? {
									action: {
										label: "Undo",
										onClick: () => setFlag(id, flag, !value, false),
									},
								}
							: undefined
					);
				},
			}
		);

	const setCategories = (id: string, tagIds: string[], onDone: () => void) =>
		patch.mutate(
			{ body: { tagIds }, id },
			{
				onSuccess: (row) => {
					changed(row);
					toast.success("Categories saved.");
					onDone();
				},
			}
		);

	const moderateThread = useMutation({
		mutationFn: (input: {
			action: "remove" | "restore";
			id: string;
			reason: string;
		}) =>
			api.post<StaffThreadRow>(
				`${FORUM_STAFF_API}/threads/${input.id}/${input.action}`,
				{ reason: input.reason }
			),
		onError: (e, input) => fail(`Could not ${input.action} the thread`)(e),
		onMutate: running.onMutate,
		onSettled: running.onSettled,
		onSuccess: (row, input) => {
			changed(row);
			toast.success(
				input.action === "remove"
					? "Removed the thread. It is hidden for everyone."
					: "Restored the thread. It is back on the forum."
			);
		},
	});

	const moderateReply = useMutation({
		mutationFn: (input: {
			action: "remove" | "restore";
			id: string;
			reason: string;
		}) =>
			api.post<StaffReplyRow>(
				`${FORUM_STAFF_API}/replies/${input.id}/${input.action}`,
				{ reason: input.reason }
			),
		onError: (e, input) => fail(`Could not ${input.action} the reply`)(e),
		onMutate: running.onMutate,
		onSettled: running.onSettled,
		onSuccess: (_row, input) => {
			refresh();
			toast.success(
				input.action === "remove"
					? "Removed the reply. It is hidden for everyone."
					: "Restored the reply. It is back in its thread."
			);
		},
	});

	return {
		busy:
			patch.isPending || moderateThread.isPending || moderateReply.isPending,
		moderateReply: moderateReply.mutate,
		moderateThread: moderateThread.mutate,
		saving: patch.isPending,
		setCategories,
		setFlag,
	};
}
